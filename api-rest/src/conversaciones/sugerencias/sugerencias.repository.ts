import { Injectable } from '@nestjs/common';
import { SupabaseService } from 'src/supabase/supabase.service';
import type { RespuestaGuardada } from '../conversaciones.repository';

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
  /** Al pasar: le falta un dato, pero puede contestar lo que siga (§33). */
  puede_seguir: boolean;
  no_supo: string | null;
  se_apoya_en: string | null;
  avisos: string[];
  /** La respuesta guardada que eligió; su PDF sale con el mensaje (§41). */
  respuesta_id: number | null;
  respuesta?: Pick<RespuestaGuardada, 'pdf'> | null;
  estado: EstadoDeSugerencia;
  /** Cuándo se leyó lo que sabía al escribirla. */
  created_at: string;
}

const TABLA = 'sugerencias_de_conversacion';
const COLUMNAS =
  'id, mensaje_id, accion, texto, nota, puede_seguir, no_supo, se_apoya_en, avisos, respuesta_id, respuesta:respuestas_guardadas(pdf), estado, created_at';

@Injectable()
export class SugerenciasRepository {
  constructor(private readonly supabase: SupabaseService) {}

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
