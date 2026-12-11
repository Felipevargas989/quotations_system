import { Injectable } from '@nestjs/common';
import { SupabaseService } from 'src/supabase/supabase.service';
import { normalizarRut } from '../historia/ganadores';
import type { OfertaLeida } from './competencia';
import {
  type CompraDelMercado,
  desdeDiasAtras,
  DIAS_RECIENTES,
  type FilaDelResumen,
  type FilaGanada,
  ganadaDeLaFila,
  type GanadaDelMercado,
  type HastaCuando,
  type OfertaCruda,
  ofertaDelMercado,
  type ResumenDeGanadas,
  resumenDeLaFila,
  variantesDelRut,
} from './ganadas';

// Lo que ganó cada competidor y dónde compitió con la empresa, desde el
// mercado de ChileCompra (decisión 164 del doc 17; migración 243). Dato
// público, sin empresa. Diez minutos en memoria: el mercado cambia de noche,
// y la lista se vuelve a pedir cada 15 s mientras se leen actas.
//
// Medido en producción el 11-12-2026: los 50 rivales de Valle del Sol suman
// 52 mil ofertas en los crudos (el mayor, 8 mil): no se traen. Lo ganado se
// pregunta a la base con `mercado_ganadas_de` y `mercado_ganadas_resumen`,
// por el índice de los ganadores del rubro; y las compras donde ofertó la
// empresa, por el índice del RUT de los crudos (0,2 s en frío).

/** De a cuántos códigos o RUT se pregunta (la URL tiene tope). */
const LOTE = 100;
const VIGENCIA_MS = 10 * 60_000;
const RECUERDOS = 50;

const lotes = <T>(lista: readonly T[], tamano = LOTE): T[][] => {
  const r: T[][] = [];
  for (let i = 0; i < lista.length; i += tamano) {
    r.push(lista.slice(i, i + tamano));
  }
  return r;
};

@Injectable()
export class GanadasDelMercadoRepository {
  private readonly memoria = new Map<string, { en: number; valor: unknown }>();

  constructor(private readonly supabase: SupabaseService) {}

  private get db() {
    return this.supabase.client;
  }

  private async recordado<T>(clave: string, pedir: () => Promise<T>) {
    const guardado = this.memoria.get(clave);
    if (guardado && Date.now() - guardado.en < VIGENCIA_MS) {
      return guardado.valor as T;
    }
    const valor = await pedir();
    this.memoria.set(clave, { en: Date.now(), valor });
    while (this.memoria.size > RECUERDOS) {
      this.memoria.delete(this.memoria.keys().next().value as string);
    }
    return valor;
  }

  /** Por cada RUT: cuántas ganó en 90 días y en 3 años, y la última. */
  resumen(ruts: readonly string[]): Promise<Map<string, ResumenDeGanadas>> {
    const unicos = [
      ...new Set(ruts.map((r) => normalizarRut(r)).filter(Boolean)),
    ].sort();
    if (unicos.length === 0) {
      return Promise.resolve(new Map<string, ResumenDeGanadas>());
    }
    return this.recordado(`resumen:${unicos.join('|')}`, async () => {
      const desde = desdeDiasAtras(DIAS_RECIENTES);
      const porLote = await Promise.all(
        lotes(unicos).map(async (lote) => {
          const [resumen, ultimas] = await Promise.all([
            this.db.rpc('mercado_ganadas_resumen', {
              p_ruts: lote,
              p_desde: desde,
            }),
            this.db.rpc('mercado_ganadas_de', { p_ruts: lote, p_por_rut: 1 }),
          ]);
          if (resumen.error) throw resumen.error;
          if (ultimas.error) throw ultimas.error;
          return {
            resumen: (resumen.data ?? []) as FilaDelResumen[],
            ultimas: (ultimas.data ?? []) as FilaGanada[],
          };
        }),
      );
      const ultima = new Map<string, GanadaDelMercado>();
      for (const l of porLote) {
        for (const f of l.ultimas) ultima.set(f.rut, ganadaDeLaFila(f));
      }
      const r = new Map<string, ResumenDeGanadas>();
      for (const l of porLote) {
        for (const f of l.resumen) {
          r.set(f.rut, resumenDeLaFila(f, ultima.get(f.rut) ?? null));
        }
      }
      return r;
    });
  }

  /** Las últimas N ganadas del rubro de un RUT, y el nombre con que gana. */
  ultimas(
    rut: string,
    cuantas: number,
  ): Promise<{ proveedor: string | null; ganadas: GanadaDelMercado[] }> {
    const limpio = normalizarRut(rut);
    return this.recordado(`ultimas:${limpio}:${cuantas}`, async () => {
      const { data, error } = await this.db.rpc('mercado_ganadas_de', {
        p_ruts: [limpio],
        p_por_rut: cuantas,
      });
      if (error) throw error;
      const filas = (data ?? []) as FilaGanada[];
      return {
        proveedor: filas.find((f) => f.proveedor)?.proveedor ?? null,
        ganadas: filas.map(ganadaDeLaFila),
      };
    });
  }

  /** Todas las ofertas de las compras del mercado (licitaciones y compras
   *  ágiles del rubro) donde ofertó la empresa: la suya y la de sus rivales,
   *  con la forma de las actas. */
  ofertasConLaEmpresa(rutEmpresa: string): Promise<OfertaLeida[]> {
    const variantes = variantesDelRut(rutEmpresa);
    if (variantes.length === 0) return Promise.resolve([]);
    return this.recordado(`empresa:${normalizarRut(rutEmpresa)}`, async () => {
      const [licitaciones, compras] = await Promise.all([
        this.codigosDe('mercado_ofertas', variantes),
        this.codigosDe('mercado_cotizaciones', variantes),
      ]);
      const crudas: OfertaCruda[] = [
        ...(await this.ofertasDe('mercado_ofertas', licitaciones)).map(
          (o) => ({ ...o, fuente: 'licitacion' }) as OfertaCruda,
        ),
        ...(await this.ofertasDe('mercado_cotizaciones', compras)).map(
          (o) => ({ ...o, fuente: 'compra_agil' }) as OfertaCruda,
        ),
      ];
      const procesos = await this.compras([...licitaciones, ...compras]);
      return crudas.map((o) => ofertaDelMercado(o, procesos.get(o.codigo)));
    });
  }

  private async codigosDe(
    tabla: 'mercado_ofertas' | 'mercado_cotizaciones',
    variantes: string[],
  ): Promise<string[]> {
    const { data, error } = await this.db
      .from(tabla)
      .select('codigo')
      .in('rut', variantes);
    if (error) throw error;
    return [
      ...new Set(((data ?? []) as { codigo: string }[]).map((f) => f.codigo)),
    ];
  }

  private async ofertasDe(
    tabla: 'mercado_ofertas' | 'mercado_cotizaciones',
    codigos: readonly string[],
  ): Promise<Record<string, unknown>[]> {
    const columnas =
      tabla === 'mercado_ofertas'
        ? 'codigo, rut, proveedor, monto_ofertado, monto_adjudicado, lineas_ofertadas, gano'
        : 'codigo, rut, proveedor, monto, elegida';
    const filas: Record<string, unknown>[] = [];
    // De a 20: una licitación puede traer decenas de ofertas y PostgREST no
    // entrega más de mil filas por pedido.
    for (const lote of lotes(codigos, 20)) {
      const { data, error } = await this.db
        .from(tabla)
        .select(columnas)
        .in('codigo', lote);
      if (error) throw error;
      filas.push(...((data ?? []) as unknown as Record<string, unknown>[]));
    }
    return filas;
  }

  private async compras(
    codigos: readonly string[],
  ): Promise<Map<string, CompraDelMercado>> {
    const r = new Map<string, CompraDelMercado>();
    for (const lote of lotes([...new Set(codigos)])) {
      const { data, error } = await this.db
        .from('mercado_compras')
        .select(
          'codigo, tipo, nombre, organismo_codigo, organismo, region, comuna, fecha_publicacion',
        )
        .in('codigo', lote);
      if (error) throw error;
      for (const c of (data ?? []) as CompraDelMercado[]) r.set(c.codigo, c);
    }
    return r;
  }

  /** Hasta cuándo llega el mercado: el día de la última carga de
   *  licitaciones y el último mes de compras ágiles. */
  hastaCuando(): Promise<HastaCuando> {
    return this.recordado('hasta', async () => {
      const ultima = async (fuente: 'licitaciones' | 'compra_agil') => {
        const { data, error } = await this.db
          .from('mercado_cargas')
          .select('mes, terminada_en')
          .eq('fuente', fuente)
          .eq('estado', 'lista')
          .order('mes', { ascending: false })
          .limit(1);
        if (error) throw error;
        return (data ?? [])[0] as
          | { mes: string; terminada_en: string | null }
          | undefined;
      };
      const [lic, ca] = await Promise.all([
        ultima('licitaciones'),
        ultima('compra_agil'),
      ]);
      return {
        licitaciones: lic?.terminada_en?.slice(0, 10) ?? null,
        compras_agiles: ca?.mes?.slice(0, 10) ?? null,
      };
    });
  }
}
