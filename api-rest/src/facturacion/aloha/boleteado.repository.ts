import { Injectable } from '@nestjs/common';
import { SupabaseService } from 'src/supabase/supabase.service';
import { elMasNuevo, type BoleteadoDeLaReserva } from './por-boletear';

/** Las solicitudes que cuentan como boleteado: todas menos la rechazada
 *  (esa nunca va al SII). */
const SOLICITUD_QUE_CUENTA = ['pendiente', 'emitiendo', 'aprobada'];
/** Las boletas emitidas directo que cuentan: la rechazada por
 *  facturacion.cl no salió. */
const BOLETA_QUE_CUENTA = ['enviando', 'por_confirmar', 'emitido'];

/**
 * LO YA BOLETEADO DE CADA RESERVA DE ALOHA (doc 26 §4, migración 221).
 * Suma las solicitudes no rechazadas y las boletas emitidas directo de la
 * reserva. Una solicitud aprobada no se cuenta dos veces: su boleta no
 * lleva la marca de la reserva, la lleva la solicitud.
 */
@Injectable()
export class BoleteadoDeAlohaRepository {
  constructor(private readonly supabase: SupabaseService) {}

  async deLasReservas(
    companyId: number,
    reservas: string[],
  ): Promise<Map<string, BoleteadoDeLaReserva>> {
    const mapa = new Map<string, BoleteadoDeLaReserva>();
    if (!reservas.length) return mapa;
    const db = this.supabase.client;
    const [sol, doc] = await Promise.all([
      db
        .from('solicitudes_de_documento')
        .select('aloha_reserva_id, tipo, total, estado, created_at')
        .eq('company_id', companyId)
        .in('aloha_reserva_id', reservas)
        .in('estado', SOLICITUD_QUE_CUENTA),
      db
        .from('documentos_tributarios')
        .select('aloha_reserva_id, tipo, total, estado, created_at')
        .eq('company_id', companyId)
        .in('aloha_reserva_id', reservas)
        .in('estado', BOLETA_QUE_CUENTA),
    ]);
    if (sol.error) throw sol.error;
    if (doc.error) throw doc.error;
    const sumar = (
      id: string,
      total: unknown,
      enCamino: boolean,
      creado: string | null,
      tipo: number,
    ) => {
      const antes: BoleteadoDeLaReserva = mapa.get(id) ?? {
        monto: 0,
        enCamino: false,
        ultimo: null,
      };
      const ultimo = elMasNuevo(antes.ultimo, creado);
      mapa.set(id, {
        monto: antes.monto + (Math.round(Number(total)) || 0),
        enCamino: antes.enCamino || enCamino,
        ultimo,
        tipo: ultimo === creado ? tipo : antes.tipo,
      });
    };
    for (const s of (sol.data ?? []) as {
      aloha_reserva_id: string;
      tipo: number;
      total: unknown;
      estado: string;
      created_at: string | null;
    }[])
      sumar(
        s.aloha_reserva_id,
        s.total,
        s.estado === 'pendiente' || s.estado === 'emitiendo',
        s.created_at,
        s.tipo,
      );
    for (const d of (doc.data ?? []) as {
      aloha_reserva_id: string;
      tipo: number;
      total: unknown;
      estado: string;
      created_at: string | null;
    }[])
      sumar(
        d.aloha_reserva_id,
        d.total,
        d.estado === 'enviando',
        d.created_at,
        d.tipo,
      );
    return mapa;
  }
}
