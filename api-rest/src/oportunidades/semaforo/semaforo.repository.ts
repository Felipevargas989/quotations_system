import { Injectable } from '@nestjs/common';
import { SupabaseService } from 'src/supabase/supabase.service';
import type {
  EstadoDeLeccion,
  FilaDeDecision,
  LeccionDelSemaforo,
  LeccionPropuesta,
} from './semaforo';

// LAS LECCIONES DEL SEMÁFORO Y SU MEDICIÓN (decisión 161, migración 232).
// Toda consulta de empresa filtra por company_id; `mp_procesos` es pública
// (doc 17, regla 4) y se lee por código.

const LECCIONES = 'oportunidades_lecciones';
const CORRIDAS = 'oportunidades_lecciones_corridas';
const DECISIONES = 'oportunidades_decisiones';
const PAGINA = 1000;

export type FilaParaLaIA = FilaDeDecision & {
  codigo: string;
  razon: string | null;
  motivo: string | null;
  motivo_detalle: string | null;
};

export type Corrida = {
  id: number;
  semana: string;
  origen: 'reloj' | 'manual';
  estado: 'corriendo' | 'lista' | 'error';
  decisiones: number | null;
  propuestas: number | null;
  costo_usd: number | null;
  error: string | null;
  creado_en: string;
  terminado_en: string | null;
};

const COLUMNAS_LECCION =
  'id, company_id, semana, texto, porque, casos, efecto, estado, decidida_en, creado_en';

@Injectable()
export class SemaforoRepository {
  constructor(private readonly supabase: SupabaseService) {}

  private get db() {
    return this.supabase.client;
  }

  /** Las decisiones de la empresa desde ese momento (ISO), en orden. */
  async decisionesDesde(
    companyId: number,
    desde: string,
  ): Promise<FilaParaLaIA[]> {
    const filas: FilaParaLaIA[] = [];
    for (let i = 0; ; i += PAGINA) {
      const { data, error } = await this.db
        .from(DECISIONES)
        .select(
          'oportunidad_id, codigo, decision, semaforo, razon, motivo, motivo_detalle, creado_en',
        )
        .eq('company_id', companyId)
        .gte('creado_en', desde)
        .order('creado_en', { ascending: true })
        .range(i, i + PAGINA - 1);
      if (error) throw error;
      filas.push(...((data ?? []) as FilaParaLaIA[]));
      if (!data || data.length < PAGINA) break;
    }
    return filas;
  }

  /** Nombre, tipo, monto y comprador de cada código (datos públicos). */
  async procesos(codigos: string[]): Promise<
    Map<
      string,
      {
        tipo: string | null;
        nombre: string | null;
        monto: number | null;
        comprador: string | null;
      }
    >
  > {
    const mapa = new Map<
      string,
      {
        tipo: string | null;
        nombre: string | null;
        monto: number | null;
        comprador: string | null;
      }
    >();
    for (let i = 0; i < codigos.length; i += 200) {
      const { data, error } = await this.db
        .from('mp_procesos')
        .select('codigo, tipo, nombre, monto, organismo, comuna')
        .in('codigo', codigos.slice(i, i + 200));
      if (error) throw error;
      for (const p of (data ?? []) as Array<{
        codigo: string;
        tipo: string | null;
        nombre: string | null;
        monto: number | null;
        organismo: string | null;
        comuna: string | null;
      }>) {
        mapa.set(p.codigo, {
          tipo: p.tipo,
          nombre: p.nombre,
          monto: p.monto === null ? null : Number(p.monto),
          comprador: [p.organismo, p.comuna].filter(Boolean).join(', ') || null,
        });
      }
    }
    return mapa;
  }

  async lecciones(companyId: number): Promise<LeccionDelSemaforo[]> {
    const { data, error } = await this.db
      .from(LECCIONES)
      .select(COLUMNAS_LECCION)
      .eq('company_id', companyId)
      .order('creado_en', { ascending: false })
      .limit(200);
    if (error) throw error;
    return (data ?? []) as LeccionDelSemaforo[];
  }

  /** Las aprobadas de todas las empresas (para la memoria del motor). */
  async aprobadasDeTodas(): Promise<
    Array<{ id: number; company_id: number; texto: string }>
  > {
    const { data, error } = await this.db
      .from(LECCIONES)
      .select('id, company_id, texto')
      .eq('estado', 'aprobada')
      .order('id', { ascending: true });
    if (error) throw error;
    return (data ?? []) as Array<{
      id: number;
      company_id: number;
      texto: string;
    }>;
  }

  /** Cambia el estado de una lección de la empresa. null = no es suya. */
  async decidir(
    companyId: number,
    id: number,
    estado: EstadoDeLeccion,
    userId: string,
  ): Promise<LeccionDelSemaforo | null> {
    const { data, error } = await this.db
      .from(LECCIONES)
      .update({
        estado,
        decidida_por: userId,
        decidida_en: new Date().toISOString(),
      })
      .eq('id', id)
      .eq('company_id', companyId)
      .select(COLUMNAS_LECCION)
      .maybeSingle();
    if (error) throw error;
    return (data as LeccionDelSemaforo | null) ?? null;
  }

  async corridaDe(companyId: number, semana: string): Promise<Corrida | null> {
    const { data, error } = await this.db
      .from(CORRIDAS)
      .select('*')
      .eq('company_id', companyId)
      .eq('semana', semana)
      .maybeSingle();
    if (error) throw error;
    return (data as Corrida | null) ?? null;
  }

  async ultimaCorrida(companyId: number): Promise<Corrida | null> {
    const { data, error } = await this.db
      .from(CORRIDAS)
      .select('*')
      .eq('company_id', companyId)
      .order('semana', { ascending: false })
      .limit(1);
    if (error) throw error;
    return ((data ?? [])[0] as Corrida | undefined) ?? null;
  }

  /** Toma la pasada de la semana: el índice único es el candado. Una que
   *  falló se puede volver a correr. null = ya hay una (corriendo o lista). */
  async tomarCorrida(
    companyId: number,
    semana: string,
    origen: 'reloj' | 'manual',
  ): Promise<number | null> {
    const previa = await this.corridaDe(companyId, semana);
    if (previa) {
      if (previa.estado !== 'error') return null;
      const { data, error } = await this.db
        .from(CORRIDAS)
        .update({
          estado: 'corriendo',
          origen,
          error: null,
          creado_en: new Date().toISOString(),
          terminado_en: null,
        })
        .eq('id', previa.id)
        .eq('company_id', companyId)
        .eq('estado', 'error')
        .select('id')
        .maybeSingle();
      if (error) throw error;
      return (data as { id: number } | null)?.id ?? null;
    }
    const { data, error } = await this.db
      .from(CORRIDAS)
      .insert({ company_id: companyId, semana, origen })
      .select('id')
      .single();
    // 23505: otra pasada la tomó en el mismo instante.
    if (error) {
      if ((error as { code?: string }).code === '23505') return null;
      throw error;
    }
    return (data as { id: number }).id;
  }

  async terminarCorrida(
    companyId: number,
    id: number,
    datos: {
      estado: 'lista' | 'error';
      decisiones?: number;
      propuestas?: number;
      modelo?: string;
      tokens_entrada?: number;
      tokens_salida?: number;
      costo_usd?: number;
      error?: string | null;
    },
  ): Promise<void> {
    const { error } = await this.db
      .from(CORRIDAS)
      .update({ ...datos, terminado_en: new Date().toISOString() })
      .eq('id', id)
      .eq('company_id', companyId);
    if (error) throw error;
  }

  async guardarPropuestas(
    companyId: number,
    semana: string,
    corridaId: number,
    propuestas: LeccionPropuesta[],
  ): Promise<void> {
    if (propuestas.length === 0) return;
    const { error } = await this.db.from(LECCIONES).insert(
      propuestas.map((p) => ({
        company_id: companyId,
        semana,
        corrida_id: corridaId,
        texto: p.texto,
        porque: p.porque,
        casos: p.casos,
        efecto: p.efecto,
      })),
    );
    if (error) throw error;
  }
}
