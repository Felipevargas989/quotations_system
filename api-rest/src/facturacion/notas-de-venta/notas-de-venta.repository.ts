import { Injectable } from '@nestjs/common';
import { SupabaseService } from 'src/supabase/supabase.service';
import { inicioDelDiaEnChile } from '../../asistente/herramientas/comun';
import { SE_FACTURA } from '../facturas/por-facturar.service';

/**
 * LO QUE LEEN LAS NOTAS DE VENTA (doc 19 §9.84). Ninguna tabla nueva: la
 * nota de venta es la marca «No emitir» que ya existe en cada origen, con
 * quién y cuándo.
 *
 * - Eventos: `eventos_facturados_fuera` (migración 191), por la fecha del
 *   evento.
 * - Cabañas: `reservas_de_aloha.boleteado_fuera` (migración 226), por la
 *   llegada.
 * - Recepción: la solicitud rechazada con «Ya está facturado» (migración
 *   200), por el día en que se pidió. «Está repetida» y «Tiene un error» no
 *   son notas de venta (Felipe, 11-12).
 *
 * Toda consulta va con `company_id`: el motor usa la llave de servicio.
 */

export const YA_ESTA_FACTURADO = 'Ya está facturado';

/** «2026-12-31» → «2027-01-01», sin pasar por la hora local. */
export const diaSiguiente = (fecha: string) => {
  const [a, m, d] = fecha.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, d + 1)).toISOString().slice(0, 10);
};

export interface EventoMarcado {
  quotation_id: string;
  numero: number;
  fecha: string | null;
  tipoDeEvento: string | null;
  total: number;
  cliente: string | null;
  marcado_por: string | null;
  marcado_en: string;
}

export interface ReservaMarcada {
  reserva_id: string;
  codigo: string | null;
  cabana: string | null;
  numero: string | null;
  huesped: string | null;
  llegada: string | null;
  salida: string | null;
  noches: number | null;
  adultos: number | null;
  monto: number;
  marcado_por: string | null;
  marcado_en: string | null;
}

export interface SolicitudYaFacturada {
  id: number;
  tipo: number;
  pedido: Record<string, unknown>;
  detalle: {
    descripcion?: string;
    cantidad?: number;
    precio?: number;
    descuento?: number | null;
  }[];
  total: number;
  medio_de_pago: string | null;
  para: string | null;
  created_at: string;
  solicitada_por_nombre: string | null;
  /** Doc 26 §6: la de una cabaña se ve en la pestaña Cabañas. */
  aloha_reserva_id: string | null;
  marcado_por: string | null;
  marcado_en: string | null;
}

@Injectable()
export class NotasDeVentaRepository {
  constructor(private readonly supabase: SupabaseService) {}

  private get db() {
    return this.supabase.client;
  }

  async eventos(
    companyId: number,
    desde: string,
    hasta: string,
    quotationId?: string,
  ): Promise<EventoMarcado[]> {
    let q = this.db
      .from('eventos_facturados_fuera')
      .select(
        'quotation_id, marcado_por_nombre, created_at, evento:quotations!inner(quotation_number, event_date, event_type, total_amount, company_id, cliente:clients(name))',
      )
      .eq('company_id', companyId)
      .eq('evento.company_id', companyId)
      // §9.84: una cotización anulada (o rechazada) después de marcarla ya
      // no se factura: no es nota de venta, ni en la lista ni en el PDF.
      .in('evento.quotation_status', SE_FACTURA);
    q = quotationId
      ? q.eq('quotation_id', quotationId)
      : q
          .gte('evento.event_date', desde)
          .lt('evento.event_date', diaSiguiente(hasta));
    const { data, error } = await q.limit(1000);
    if (error) throw error;
    return (
      (data ?? []) as unknown as {
        quotation_id: string;
        marcado_por_nombre: string | null;
        created_at: string;
        evento: {
          quotation_number: number;
          event_date: string | null;
          event_type: string | null;
          total_amount: number | string | null;
          cliente: { name?: string | null } | null;
        } | null;
      }[]
    ).flatMap((m) =>
      m.evento
        ? [
            {
              quotation_id: m.quotation_id,
              numero: m.evento.quotation_number,
              fecha: m.evento.event_date?.slice(0, 10) ?? null,
              tipoDeEvento: m.evento.event_type,
              total: Math.round(Number(m.evento.total_amount ?? 0)),
              cliente: m.evento.cliente?.name?.trim() || null,
              marcado_por: m.marcado_por_nombre,
              marcado_en: m.created_at,
            },
          ]
        : [],
    );
  }

  async reservas(
    companyId: number,
    desde: string,
    hasta: string,
    reservaId?: string,
  ): Promise<ReservaMarcada[]> {
    let q = this.db
      .from('reservas_de_aloha')
      .select(
        'reserva_id, codigo, cabana, numero, huesped, llegada, salida, noches, adultos, boleteado_fuera, boleteado_fuera_por, boleteado_fuera_en',
      )
      .eq('company_id', companyId)
      .gt('boleteado_fuera', 0);
    q = reservaId
      ? q.eq('reserva_id', reservaId)
      : q.gte('llegada', desde).lt('llegada', diaSiguiente(hasta));
    const { data, error } = await q.limit(1000);
    if (error) throw error;
    return (
      (data ?? []) as {
        reserva_id: string;
        codigo: string | null;
        cabana: string | null;
        numero: string | null;
        huesped: string | null;
        llegada: string | null;
        salida: string | null;
        noches: number | null;
        adultos: number | null;
        boleteado_fuera: number | string;
        boleteado_fuera_por: string | null;
        boleteado_fuera_en: string | null;
      }[]
    ).map((r) => ({
      reserva_id: r.reserva_id,
      codigo: r.codigo,
      cabana: r.cabana,
      numero: r.numero,
      huesped: r.huesped,
      llegada: r.llegada?.slice(0, 10) ?? null,
      salida: r.salida?.slice(0, 10) ?? null,
      noches: r.noches,
      adultos: r.adultos,
      monto: Math.round(Number(r.boleteado_fuera)),
      marcado_por: r.boleteado_fuera_por,
      marcado_en: r.boleteado_fuera_en,
    }));
  }

  async solicitudes(
    companyId: number,
    desde: string,
    hasta: string,
    id?: number,
  ): Promise<SolicitudYaFacturada[]> {
    let q = this.db
      .from('solicitudes_de_documento')
      .select(
        'id, tipo, pedido, detalle, total, medio_de_pago, para, created_at, solicitada_por_nombre, aloha_reserva_id, resuelta_por_nombre, resuelta_en',
      )
      .eq('company_id', companyId)
      .eq('estado', 'rechazada')
      .eq('motivo_rechazo', YA_ESTA_FACTURADO);
    q =
      id != null
        ? q.eq('id', id)
        : // §9.84: el día de Chile, no el de UTC (una pedida el 30-11 a las
          // 22:30 es del 30-11).
          q
            .gte('created_at', inicioDelDiaEnChile(desde))
            .lt('created_at', inicioDelDiaEnChile(diaSiguiente(hasta)));
    const { data, error } = await q.limit(1000);
    if (error) throw error;
    return (
      (data ?? []) as (Omit<
        SolicitudYaFacturada,
        'marcado_por' | 'marcado_en' | 'total'
      > & {
        total: number | string;
        resuelta_por_nombre: string | null;
        resuelta_en: string | null;
      })[]
    ).map(({ resuelta_por_nombre, resuelta_en, ...s }) => ({
      ...s,
      total: Math.round(Number(s.total)),
      detalle: s.detalle ?? [],
      pedido: s.pedido ?? {},
      aloha_reserva_id: s.aloha_reserva_id ?? null,
      marcado_por: resuelta_por_nombre,
      marcado_en: resuelta_en,
    }));
  }

  /** «✓ Emitir» en Cabañas: la reserva vuelve a «Por boletear». */
  async devolverReserva(companyId: number, reservaId: string) {
    const { data, error } = await this.db
      .from('reservas_de_aloha')
      .update({
        boleteado_fuera: 0,
        boleteado_fuera_por: null,
        boleteado_fuera_en: null,
      })
      .eq('company_id', companyId)
      .eq('reserva_id', reservaId)
      .gt('boleteado_fuera', 0)
      .select('reserva_id');
    if (error) throw error;
    return (data ?? []).length > 0;
  }

  /** «✓ Emitir» en Recepción: la solicitud vuelve a «Por aprobar». */
  async devolverSolicitud(companyId: number, id: number) {
    const { data, error } = await this.db
      .from('solicitudes_de_documento')
      .update({
        estado: 'pendiente',
        motivo_rechazo: null,
        resuelta_por: null,
        resuelta_por_nombre: null,
        resuelta_en: null,
      })
      .eq('company_id', companyId)
      .eq('id', id)
      .eq('estado', 'rechazada')
      .eq('motivo_rechazo', YA_ESTA_FACTURADO)
      .select('id');
    if (error) throw error;
    return (data ?? []).length > 0;
  }
}
