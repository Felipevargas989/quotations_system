import { Injectable } from '@nestjs/common';
import { SupabaseService } from 'src/supabase/supabase.service';
import {
  COLUMNAS_DEL_LATE,
  type LateCheckout,
} from './late-checkout.repository';

export type EstadoDeReserva =
  | 'preparada'
  | 'creando'
  | 'reservada'
  | 'por_revisar'
  | 'descartada'
  | 'vencida'
  | 'confirmada'
  | 'liberada';

/** Quién hace el cambio: una persona, o BelIA cuando atiende sola. */
export interface Quien {
  id: string | null;
  company_id: number;
  full_name: string;
}

/** Lo que BelIA deja listo para reservar. */
export interface DatosDeReserva {
  unidad_id: string;
  cabana: string;
  tarifa_id: string;
  tarifa: string;
  llegada: string;
  salida: string;
  personas: number;
  total: number;
  nombre: string;
  apellido: string;
  telefono: string;
  correo: string;
}

/** Una reserva preparada en un chat (migración 262). */
export interface ReservaDelChat extends DatosDeReserva {
  id: number;
  /** Lo que escribió el cliente cuando quedó lista. */
  mensaje_id: number;
  estado: EstadoDeReserva;
  vence_en: string | null;
  resuelta_por_nombre: string | null;
  resuelta_en: string | null;
  aloha_reserva_id: string | null;
  link_pago: string | null;
  link_monto: number | null;
  link_pedido_en: string | null;
  pagado: number | null;
  /** El último que pidió (§79). Solo lo trae `delChat`. */
  late?: LateCheckout | null;
}

/** Una que ya está en Aloha y hay que seguir mirando. */
export interface ReservaEnAloha extends ReservaDelChat {
  conversacion_id: number;
  aloha_reserva_id: string;
}

/** Después de esto, un pedido de link quedó a medio camino. */
const LINK_COLGADO_MS = 120_000;
/** Un link sigue vivo aunque la cabaña se suelte: se mira unos días más. */
const LIBERADA_MS = 7 * 86_400_000;

const TABLA = 'reservas_de_conversacion';
const COLUMNAS =
  'id, mensaje_id, estado, unidad_id, cabana, tarifa_id, tarifa, llegada, salida, personas, total, nombre, apellido, telefono, correo, vence_en, resuelta_por_nombre, resuelta_en, aloha_reserva_id, link_pago, link_monto, link_pedido_en, pagado';

@Injectable()
export class ReservasDelChatRepository {
  constructor(private readonly supabase: SupabaseService) {}

  /** Guarda la nueva; la que seguía sin aprobar queda vencida. */
  async guardar(
    companyId: number,
    conversacionId: number,
    mensajeId: number,
    datos: DatosDeReserva,
  ): Promise<void> {
    const { error: alVencer } = await this.supabase.client
      .from(TABLA)
      .update({ estado: 'vencida' })
      .eq('company_id', companyId)
      .eq('conversacion_id', conversacionId)
      .eq('estado', 'preparada')
      .lt('mensaje_id', mensajeId);
    if (alVencer) throw alVencer;
    const { error } = await this.supabase.client.from(TABLA).upsert(
      {
        ...datos,
        company_id: companyId,
        conversacion_id: conversacionId,
        mensaje_id: mensajeId,
      },
      { onConflict: 'conversacion_id,mensaje_id', ignoreDuplicates: true },
    );
    if (error) throw error;
  }

  /** La última que sigue a la vista en el chat. */
  async delChat(
    companyId: number,
    conversacionId: number,
  ): Promise<ReservaDelChat | null> {
    const { data, error } = await this.supabase.client
      .from(TABLA)
      .select(
        `${COLUMNAS}, lates:late_checkouts_de_conversacion(${COLUMNAS_DEL_LATE})`,
      )
      .eq('company_id', companyId)
      .eq('conversacion_id', conversacionId)
      .in('estado', [
        'preparada',
        'creando',
        'reservada',
        'por_revisar',
        'confirmada',
        'liberada',
      ])
      .order('id', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    if (!data) return null;
    const { lates, ...r } = data as unknown as ReservaDelChat & {
      lates?: LateCheckout[];
    };
    const late = (lates ?? []).sort((a, b) => b.id - a.id)[0] ?? null;
    return { ...r, late };
  }

  /** Cambia el estado solo si sigue en el que se espera: null si otra
   *  persona llegó antes. */
  async pasar(
    companyId: number,
    conversacionId: number,
    id: number,
    desde: EstadoDeReserva,
    cambios: {
      estado: EstadoDeReserva;
      aloha_reserva_id?: string;
      vence_en?: string;
      pagado?: number;
      resuelta_por?: string | null;
      resuelta_por_nombre?: string | null;
    },
  ): Promise<ReservaDelChat | null> {
    const { data, error } = await this.supabase.client
      .from(TABLA)
      .update({ ...cambios, resuelta_en: new Date().toISOString() })
      .eq('id', id)
      .eq('company_id', companyId)
      .eq('conversacion_id', conversacionId)
      .eq('estado', desde)
      .select(COLUMNAS)
      .maybeSingle();
    if (error) throw error;
    return data as unknown as ReservaDelChat | null;
  }

  /** Toma el pedido del link: null si ya tiene, o si otro lo está creando.
   *  Lee y toma con filtros simples: PostgREST falla con un `or` al
   *  actualizar («column does not exist», medido el 22-12-2026). */
  async pedirLink(
    companyId: number,
    conversacionId: number,
    id: number,
  ): Promise<ReservaDelChat | null> {
    const { data: antes, error: alLeer } = await this.supabase.client
      .from(TABLA)
      .select('link_pedido_en')
      .eq('id', id)
      .eq('company_id', companyId)
      .eq('conversacion_id', conversacionId)
      .maybeSingle();
    if (alLeer) throw alLeer;
    const pedido = (antes as { link_pedido_en: string | null } | null)
      ?.link_pedido_en;
    if (pedido && Date.parse(pedido) > Date.now() - LINK_COLGADO_MS)
      return null;
    const toma = this.supabase.client
      .from(TABLA)
      .update({ link_pedido_en: new Date().toISOString() })
      .eq('id', id)
      .eq('company_id', companyId)
      .eq('conversacion_id', conversacionId)
      .eq('estado', 'reservada')
      .is('link_pago', null);
    // Solo si nadie lo tomó desde que se leyó.
    const { data, error } = await (
      pedido
        ? toma.eq('link_pedido_en', pedido)
        : toma.is('link_pedido_en', null)
    )
      .select(COLUMNAS)
      .maybeSingle();
    if (error) throw error;
    return data as unknown as ReservaDelChat | null;
  }

  async guardarLink(
    companyId: number,
    id: number,
    link: { link_pago: string; link_monto: number },
  ): Promise<void> {
    const { error } = await this.supabase.client
      .from(TABLA)
      // La hora en que quedó: BelIA rehace lo que pensó antes.
      .update({ ...link, link_pedido_en: new Date().toISOString() })
      .eq('id', id)
      .eq('company_id', companyId);
    if (error) throw error;
  }

  async soltarLink(companyId: number, id: number): Promise<void> {
    const { error } = await this.supabase.client
      .from(TABLA)
      .update({ link_pedido_en: null })
      .eq('id', id)
      .eq('company_id', companyId);
    if (error) throw error;
  }

  /** El chat de una reserva de Aloha que todavía hay que mirar. */
  async chatDe(companyId: number, reserva: string): Promise<number | null> {
    const { data, error } = await this.supabase.client
      .from(TABLA)
      .select('conversacion_id')
      .eq('company_id', companyId)
      .eq('aloha_reserva_id', reserva)
      .in('estado', ['reservada', 'liberada'])
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    return (
      (data as { conversacion_id: number } | null)?.conversacion_id ?? null
    );
  }

  /** Las que esperan pago, y las soltadas hace poco que tenían link. */
  async enAloha(
    companyId: number,
    conversacionId?: number,
  ): Promise<ReservaEnAloha[]> {
    const hace = new Date(Date.now() - LIBERADA_MS).toISOString();
    let consulta = this.supabase.client
      .from(TABLA)
      .select(`${COLUMNAS}, conversacion_id`)
      .eq('company_id', companyId)
      .not('aloha_reserva_id', 'is', null)
      .or(
        `estado.eq.reservada,and(estado.eq.liberada,link_pago.not.is.null,resuelta_en.gt.${hace})`,
      );
    if (conversacionId)
      consulta = consulta.eq('conversacion_id', conversacionId);
    const { data, error } = await consulta.order('id').limit(100);
    if (error) throw error;
    return (data ?? []) as unknown as ReservaEnAloha[];
  }
}
