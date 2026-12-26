import { Injectable } from '@nestjs/common';
import { SupabaseService } from 'src/supabase/supabase.service';

export type EstadoDelLate =
  | 'pedido'
  | 'cobrando'
  | 'por_revisar'
  | 'por_pagar'
  | 'pagado'
  | 'rechazado'
  | 'anulado';

/** El late check-out de una reserva del chat (migración 279). */
export interface LateCheckout {
  id: number;
  estado: EstadoDelLate;
  monto: number;
  /** El cargo ya está en Aloha: al reintentar no se suma otro. */
  cargo_en: string | null;
  link_pago: string | null;
  resuelto_por_nombre: string | null;
  cambio_en: string;
}

/** Uno que espera el pago, con la reserva de Aloha en que se paga. */
export interface LatePorPagar extends LateCheckout {
  conversacion_id: number;
  link_pago: string;
  reserva: { aloha_reserva_id: string; nombre: string; salida: string };
}

const TABLA = 'late_checkouts_de_conversacion';
export const COLUMNAS_DEL_LATE =
  'id, estado, monto, cargo_en, link_pago, resuelto_por_nombre, cambio_en';
/** Un link sin pagar se deja de mirar después de esto. */
const SE_MIRA_MS = 60 * 86_400_000;

@Injectable()
export class LateCheckoutRepository {
  constructor(private readonly supabase: SupabaseService) {}

  /** Lo pidió. Si ya hay uno vigente en esa reserva, queda ese. */
  async guardar(
    companyId: number,
    conversacionId: number,
    datos: { reserva_id: number; monto: number },
  ): Promise<void> {
    const { error } = await this.supabase.client.from(TABLA).insert({
      ...datos,
      company_id: companyId,
      conversacion_id: conversacionId,
    });
    if (error && error.code !== '23505') throw error;
  }

  /** Cambia solo si sigue como se vio: null si alguien llegó antes. */
  async pasar(
    companyId: number,
    conversacionId: number,
    visto: Pick<LateCheckout, 'id' | 'estado'>,
    cambios: Partial<
      Pick<LateCheckout, 'estado' | 'link_pago' | 'resuelto_por_nombre'>
    > & { resuelto_por?: string | null },
  ): Promise<LateCheckout | null> {
    const { data, error } = await this.supabase.client
      .from(TABLA)
      .update({ ...cambios, cambio_en: new Date().toISOString() })
      .eq('id', visto.id)
      .eq('company_id', companyId)
      .eq('conversacion_id', conversacionId)
      .eq('estado', visto.estado)
      .select(COLUMNAS_DEL_LATE)
      .maybeSingle();
    if (error) throw error;
    return data as unknown as LateCheckout | null;
  }

  async anotarCargo(companyId: number, id: number): Promise<void> {
    const { error } = await this.supabase.client
      .from(TABLA)
      .update({ cargo_en: new Date().toISOString() })
      .eq('id', id)
      .eq('company_id', companyId);
    if (error) throw error;
  }

  /** Los que esperan pago en Aloha; los simulados no traen reserva. */
  async porPagar(
    companyId: number,
    reservaDeAloha?: string,
  ): Promise<LatePorPagar[]> {
    let consulta = this.supabase.client
      .from(TABLA)
      .select(
        `${COLUMNAS_DEL_LATE}, conversacion_id, reserva:reservas_de_conversacion!inner(aloha_reserva_id, nombre, salida)`,
      )
      .eq('company_id', companyId)
      .eq('estado', 'por_pagar')
      .not('link_pago', 'is', null)
      .not('reserva.aloha_reserva_id', 'is', null)
      .gt('cambio_en', new Date(Date.now() - SE_MIRA_MS).toISOString());
    if (reservaDeAloha)
      consulta = consulta.eq('reserva.aloha_reserva_id', reservaDeAloha);
    const { data, error } = await consulta.order('id').limit(100);
    if (error) throw error;
    return (data ?? []) as unknown as LatePorPagar[];
  }
}
