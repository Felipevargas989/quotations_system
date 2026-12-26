import { Injectable } from '@nestjs/common';
import { SupabaseService } from 'src/supabase/supabase.service';
import type { RespuestaGuardada } from '../conversaciones.repository';
import type { EstadiaEnConversacion } from './lo-que-sugiere';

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
  /** El cliente se despidió y no queda nada pendiente (§51). */
  se_despide: boolean;
  /** Escribe por una empresa o institución (§75). */
  es_empresa: boolean;
  /** Las noches de cabaña que el cliente está viendo (§85). */
  estadia?: EstadiaEnConversacion | null;
  no_supo: string | null;
  /** Con fecha: ya se enseñó o es solo de este caso (§84). */
  no_supo_visto_en?: string | null;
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
const TOPE_DE_PREGUNTAS = 30;
const COLUMNAS =
  'id, mensaje_id, accion, texto, nota, puede_seguir, se_despide, es_empresa, no_supo, no_supo_visto_en, se_apoya_en, avisos, respuesta_id, respuesta:respuestas_guardadas(pdf), estado, created_at';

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

  /** Lo que le preguntaron y no supo, en los canales que esa persona ve. */
  async noSupo(companyId: number, canales: number[]) {
    if (!canales.length) return [];
    const { data, error } = await this.supabase.client
      .from(TABLA)
      .select(
        'id, no_supo, created_at, chat:conversaciones!inner(contacto_nombre, canal_id)',
      )
      .eq('company_id', companyId)
      .in('chat.canal_id', canales)
      .not('no_supo', 'is', null)
      .is('no_supo_visto_en', null)
      .order('id', { ascending: false })
      .limit(TOPE_DE_PREGUNTAS);
    if (error) throw error;
    return (
      (data ?? []) as unknown as {
        id: number;
        no_supo: string;
        created_at: string;
        chat: { contacto_nombre: string | null };
      }[]
    ).map(({ chat, ...p }) => ({ ...p, contacto: chat.contacto_nombre }));
  }

  /** Ya se le enseñó, o no se enseña. */
  async noSupoVisto(companyId: number, id: number): Promise<void> {
    const { error } = await this.supabase.client
      .from(TABLA)
      .update({ no_supo_visto_en: new Date().toISOString() })
      .eq('id', id)
      .eq('company_id', companyId);
    if (error) throw error;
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

  /** Las noches de cabaña en que quedó la conversación, si quedó en alguna. */
  async estadiaDe(
    companyId: number,
    conversacionId: number,
  ): Promise<EstadiaEnConversacion | null> {
    const { data, error } = await this.supabase.client
      .from(TABLA)
      .select('estadia')
      .eq('company_id', companyId)
      .eq('conversacion_id', conversacionId)
      .order('mensaje_id', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    return (
      (data as { estadia: EstadiaEnConversacion | null } | null)?.estadia ??
      null
    );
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
