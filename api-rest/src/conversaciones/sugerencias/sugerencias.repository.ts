import { Injectable } from '@nestjs/common';
import { SupabaseService } from 'src/supabase/supabase.service';
import { grandeDesde } from './cliente-grande';

export type EstadoDeSugerencia =
  | 'propuesta'
  | 'tal_cual'
  | 'corregida'
  | 'no_usada'
  | 'descartada'
  | 'vencida';

/** Lo que BelIA propuso responder (migración 261). */
export interface Sugerencia {
  id: number;
  mensaje_id: number;
  accion: 'responder' | 'pasar';
  texto: string;
  nota: string | null;
  no_supo: string | null;
  se_apoya_en: string | null;
  avisos: string[];
  estado: EstadoDeSugerencia;
  /** Cuándo se leyó lo que sabía al escribirla. */
  created_at: string;
}

const TABLA = 'sugerencias_de_conversacion';
const COLUMNAS =
  'id, mensaje_id, accion, texto, nota, no_supo, se_apoya_en, avisos, estado, created_at';

@Injectable()
export class SugerenciasRepository {
  constructor(private readonly supabase: SupabaseService) {}

  /** Desde cuántas personas una empresa es cliente grande: el monto de Mi
   *  empresa contra lo que pagaron las empresas en los últimos 18 meses. */
  async grandeDesde(companyId: number): Promise<number | null> {
    const desde = new Date();
    desde.setMonth(desde.getMonth() - 18);
    const [empresa, tipos, ventas] = await Promise.all([
      this.supabase.client
        .from('companies')
        .select('high_value_threshold')
        .eq('id', companyId)
        .maybeSingle(),
      this.supabase.client
        .from('client_types')
        .select('name')
        .eq('company_id', companyId)
        .eq('es_particular', true),
      this.supabase.client
        .from('quotations')
        .select('total_amount, people_count, clients(client_type)')
        .eq('company_id', companyId)
        .in('quotation_status', ['aceptada', 'realizada'])
        .gte('event_date', desde.toISOString())
        .gte('people_count', 10)
        .limit(1000),
    ]);
    const error = empresa.error ?? tipos.error ?? ventas.error;
    if (error) throw error;
    const particulares = new Set(
      ((tipos.data ?? []) as { name: string }[]).map((t) => t.name),
    );
    const filas = (ventas.data ?? []) as unknown as {
      total_amount: number | string | null;
      people_count: number;
      clients: { client_type: string | null } | null;
    }[];
    const umbral = (
      empresa.data as { high_value_threshold: number | string | null } | null
    )?.high_value_threshold;
    return grandeDesde(
      umbral == null ? null : Number(umbral),
      filas
        .filter((v) => !particulares.has(v.clients?.client_type ?? ''))
        .map((v) => ({
          total: Number(v.total_amount ?? 0),
          personas: v.people_count,
        })),
    );
  }

  async deMensaje(
    companyId: number,
    conversacionId: number,
    mensajeId: number,
  ): Promise<Sugerencia | null> {
    const { data, error } = await this.supabase.client
      .from(TABLA)
      .select(COLUMNAS)
      .eq('company_id', companyId)
      .eq('conversacion_id', conversacionId)
      .eq('mensaje_id', mensajeId)
      .maybeSingle();
    if (error) throw error;
    return data as unknown as Sugerencia | null;
  }

  /** Guarda la nueva; las que quedaron sin usar porque el cliente siguió
   *  escribiendo, vencen. Si ya había una de ese mensaje, vale esa. */
  async guardar(
    companyId: number,
    conversacionId: number,
    s: Omit<Sugerencia, 'id' | 'estado'> & { modelo: string },
  ): Promise<Sugerencia | null> {
    const { error: alVencer } = await this.supabase.client
      .from(TABLA)
      .update({ estado: 'vencida' })
      .eq('company_id', companyId)
      .eq('conversacion_id', conversacionId)
      .eq('estado', 'propuesta')
      .lt('mensaje_id', s.mensaje_id);
    if (alVencer) throw alVencer;
    const { error } = await this.supabase.client
      .from(TABLA)
      .upsert(
        { ...s, company_id: companyId, conversacion_id: conversacionId },
        { onConflict: 'conversacion_id,mensaje_id', ignoreDuplicates: true },
      );
    if (error) throw error;
    return this.deMensaje(companyId, conversacionId, s.mensaje_id);
  }

  /** La misma, pensada de nuevo porque cambió la reserva. Si la persona ya
   *  hizo algo con ella, queda como estaba. */
  async rehacer(
    companyId: number,
    conversacionId: number,
    id: number,
    s: Omit<Sugerencia, 'id' | 'estado'> & { modelo: string },
  ): Promise<Sugerencia | null> {
    const { error } = await this.supabase.client
      .from(TABLA)
      .update(s)
      .eq('id', id)
      .eq('company_id', companyId)
      .eq('conversacion_id', conversacionId)
      .eq('estado', 'propuesta');
    if (error) throw error;
    return this.deMensaje(companyId, conversacionId, s.mensaje_id);
  }

  /** La que está a la vista en un chat. */
  async pendiente(
    companyId: number,
    conversacionId: number,
  ): Promise<Sugerencia | null> {
    const { data, error } = await this.supabase.client
      .from(TABLA)
      .select(COLUMNAS)
      .eq('company_id', companyId)
      .eq('conversacion_id', conversacionId)
      .eq('estado', 'propuesta')
      .order('mensaje_id', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    return data as unknown as Sugerencia | null;
  }

  /** Solo una que sigue propuesta: lo ya resuelto no se reescribe. */
  async resolver(
    companyId: number,
    conversacionId: number,
    id: number,
    cambios: {
      estado: EstadoDeSugerencia;
      texto_enviado?: string;
      resuelta_por: string | null;
    },
  ): Promise<void> {
    const { error } = await this.supabase.client
      .from(TABLA)
      .update({ ...cambios, resuelta_en: new Date().toISOString() })
      .eq('id', id)
      .eq('company_id', companyId)
      .eq('conversacion_id', conversacionId)
      .eq('estado', 'propuesta');
    if (error) throw error;
  }

  async gastado(companyId: number, desde: string): Promise<number> {
    const { data, error } = await this.supabase.client.rpc('gasto_de_ia', {
      p_company_id: companyId,
      p_funcion: 'atender_cliente',
      p_desde: desde,
    });
    if (error) throw error;
    return Number(data) || 0;
  }
}
