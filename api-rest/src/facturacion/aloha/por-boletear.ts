import type { ReservaDeAloha } from 'src/aloha/reservas.repository';
import type { LineaDeDetalle } from '../archivo/tipos';

/**
 * «POR BOLETEAR» DESDE ALOHA (doc 26 §4; Felipe, 30-11-2026). Puro: no lee
 * la base.
 *
 * - A2: se boletea lo pagado en Aloha, no el total de la reserva.
 * - A3: todos los canales.
 * - A4: aparece cuando la reserva hizo check-in (o ya salió) y tiene algo
 *   pagado sin boletear; si se paga más después, aparece solo la
 *   diferencia. El abono antes de llegar espera al check-in.
 * - A5: si no se boletea, al día siguiente de la llegada se pone en ámbar.
 * - Si lo boleteado pasa lo pagado (un pago revertido o reembolsado después
 *   de boletear), sale en rojo para revisar: eso se arregla con una nota de
 *   crédito, a mano, nunca solo.
 */

/** Los estados de Aloha en que el huésped ya llegó. */
export const YA_LLEGO = ['checked_in', 'checked_out'];

/** Lo que ya va boleteado de una reserva, y si hay una boleta en camino
 *  (una solicitud por aprobar o una boleta enviándose). */
export interface BoleteadoDeLaReserva {
  monto: number;
  enCamino: boolean;
}

export interface FilaPorBoletear {
  reserva_id: string;
  codigo: string | null;
  cabana: string | null;
  numero: string | null;
  huesped: string | null;
  correo: string | null;
  llegada: string | null;
  salida: string | null;
  noches: number | null;
  estado: string | null;
  total: number;
  pagado: number;
  saldo: number;
  boleteado: number;
  por_boletear: number;
  en_camino: boolean;
  /** A5: pasó el día de llegada y sigue sin boletear. */
  atrasada: boolean;
  /** Boleteado de más: revisar con nota de crédito. */
  revisar: boolean;
}

/** «Cabaña 4», o el tipo de cabaña si Aloha no dice el número. Cabe en
 *  los 22 de `para` de la solicitud. */
export const cabanaCorta = (r: Pick<ReservaDeAloha, 'numero' | 'cabana'>) =>
  (r.numero ? `Cabaña ${r.numero}` : (r.cabana ?? 'Cabaña')).slice(0, 22);

/** «18-12» desde «2026-12-18». */
const diaMes = (fecha: string | null) =>
  fecha ? `${fecha.slice(8, 10)}-${fecha.slice(5, 7)}` : '';

/** La línea de la boleta: «Alojamiento Cabaña 4 · VDSQ-000623 · 18-12 al
 *  20-12», con el monto con IVA (la boleta va con IVA incluido). */
export const lineaDeLaReserva = (
  r: Pick<
    ReservaDeAloha,
    'numero' | 'cabana' | 'codigo' | 'llegada' | 'salida'
  >,
  monto: number,
): LineaDeDetalle => {
  const fechas =
    r.llegada && r.salida
      ? ` · ${diaMes(r.llegada)} al ${diaMes(r.salida)}`
      : '';
  const codigo = r.codigo ? ` · ${r.codigo}` : '';
  return {
    descripcion: `Alojamiento ${cabanaCorta(r)}${codigo}${fechas}`.slice(0, 80),
    cantidad: 1,
    precio: monto,
  };
};

export const filasPorBoletear = (
  reservas: ReservaDeAloha[],
  boleteado: Map<string, BoleteadoDeLaReserva>,
  hoy: string,
): FilaPorBoletear[] =>
  reservas
    .filter((r) => YA_LLEGO.includes(r.estado ?? ''))
    .map((r) => {
      const b = boleteado.get(r.reserva_id) ?? { monto: 0, enCamino: false };
      const porBoletear = Math.max(0, r.pagado - b.monto);
      return {
        reserva_id: r.reserva_id,
        codigo: r.codigo,
        cabana: r.cabana,
        numero: r.numero,
        huesped: r.huesped,
        correo: r.correo,
        llegada: r.llegada,
        salida: r.salida,
        noches: r.noches,
        estado: r.estado,
        total: r.total,
        pagado: r.pagado,
        saldo: r.saldo,
        boleteado: b.monto,
        por_boletear: porBoletear,
        en_camino: b.enCamino,
        atrasada: porBoletear > 0 && !!r.llegada && r.llegada < hoy,
        revisar: b.monto > r.pagado,
      };
    })
    .filter((f) => f.por_boletear > 0 || f.revisar || f.en_camino);
