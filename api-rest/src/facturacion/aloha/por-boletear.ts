import type { ReservaDeAloha } from 'src/aloha/reservas.repository';
import { hoyEnChile } from '../../oportunidades/analisis/comun';
import type { LineaDeDetalle, Receptor } from '../archivo/tipos';
import type { DtePedido } from '../facturas/borrador';
import type { MedioDePago } from '../facturas/pago-de-la-factura';

/** Cuánto atrás se miran las reservas: una que salió hace más de dos
 *  meses ya no se boletea desde aquí. */
const DIAS_HACIA_ATRAS = 60;
const DIA = 24 * 60 * 60 * 1000;

/** Desde qué salida mira «Por boletear». §9.84: la nota de venta la usa
 *  para saber si «✓ Emitir» de verdad devuelve la reserva a la lista. */
export const desdeDePorBoletear = (ahora: number = Date.now()) =>
  hoyEnChile(new Date(ahora - DIAS_HACIA_ATRAS * DIA));

/**
 * «POR BOLETEAR» DESDE ALOHA (doc 26 §4; Felipe, 30-11-2026). Puro: no lee
 * la base.
 *
 * - A2: se boletea lo pagado en Aloha, no el total de la reserva.
 * - A3: todos los canales.
 * - A4'' (doc 26 §5.6, Felipe 02-12-2026; reemplaza a A4' «al pagar»):
 *   aparece cuando Aloha marca el check-in (`checked_in` o `checked_out`)
 *   y tiene algo pagado; si se paga más después, aparece solo la
 *   diferencia. La pagada que no hizo check-in (no llegó, o recepción no
 *   lo marcó en Aloha) aparece sola al día siguiente de su llegada, con
 *   «Sin check-in», en cualquier estado: también una cancelada o un
 *   no-show que se quedó con la plata.
 * - A5: si no se boletea, al día siguiente de la llegada se pone en ámbar.
 * - Si lo boleteado pasa lo pagado (un pago revertido o reembolsado después
 *   de boletear), sale en rojo para revisar: eso se arregla con una nota de
 *   crédito, a mano, nunca solo.
 */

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
  /** Por qué está en la lista: hizo check-in, o pasó su llegada sin
   *  check-in (doc 26 §5.6). Nada: aún no llega (solo se ve si tiene un
   *  documento en camino o boleteado de más). */
  motivo: MotivoDeLaFila | null;
  /** A5: pasó el día de la llegada y sigue sin boletear. */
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

/**
 * Lo que falta por boletear: lo pagado menos lo boleteado. La factura
 * lleva el neto con decimales y el SII redondea neto e IVA por separado,
 * así que su total puede quedar $1 arriba o abajo de lo pagado: con algo
 * ya emitido, una diferencia de $1 se da por cuadrada (doc 26 §4.1).
 */
export const porBoletearDe = (pagado: number, boleteado: number) => {
  const diferencia = pagado - boleteado;
  if (boleteado > 0 && Math.abs(diferencia) <= 1) return 0;
  return Math.max(0, diferencia);
};

/** La factura de una reserva (doc 26 §4.1): al contado, una sola línea con
 *  el monto con IVA y la marca de la reserva. */
export const facturaDeLaReserva = (
  r: Pick<
    ReservaDeAloha,
    'reserva_id' | 'numero' | 'cabana' | 'codigo' | 'llegada' | 'salida'
  >,
  monto: number,
  d: { receptor: Receptor; correo: string | null; medioDePago: MedioDePago },
): DtePedido => {
  const linea = lineaDeLaReserva(r, monto);
  return {
    tipo: 33,
    orden_de_compra_id: null,
    receptor: { ...d.receptor, correo: d.receptor.correo || d.correo },
    lineas: [
      {
        descripcion: linea.descripcion,
        descripcion_larga: null,
        cantidad: 1,
        precio: monto,
      },
    ],
    referencias: [],
    pedir_siempre: [],
    forma_de_pago: 1,
    plazo_dias: null,
    medio_de_pago: d.medioDePago,
    aloha_reserva_id: r.reserva_id,
  };
};

/** Lo boleteado en Eventia más lo dado por boleteado fuera («Ya está
 *  boleteada», doc 26 §4.2, migración 226). */
export const conLoDeFuera = (
  r: Pick<ReservaDeAloha, 'boleteado_fuera'>,
  b: BoleteadoDeLaReserva | undefined,
): BoleteadoDeLaReserva => ({
  monto: (b?.monto ?? 0) + (r.boleteado_fuera ?? 0),
  enCamino: b?.enCamino ?? false,
});

/** Los estados de Aloha que dicen que el huésped llegó. */
const CON_CHECK_IN = new Set(['checked_in', 'checked_out']);

export type MotivoDeLaFila = 'check_in' | 'sin_check_in';

/**
 * Doc 26 §5.6 (Felipe, 02-12-2026): «el momento de hacer la boleta o
 * factura es cuando el cliente hace check-in». Sin check-in, la reserva
 * espera hasta el día siguiente de su llegada (la fecha de Aloha, sin
 * convertir); antes de eso no está en la lista.
 */
export const motivoDeLaFila = (
  r: Pick<ReservaDeAloha, 'estado' | 'llegada'>,
  hoy: string,
): MotivoDeLaFila | null => {
  if (r.estado && CON_CHECK_IN.has(r.estado)) return 'check_in';
  if (r.llegada && r.llegada < hoy) return 'sin_check_in';
  return null;
};

/** El día desde el que se cuenta el atraso: la llegada; sin fecha, el día
 *  en que Eventia vio el pago (o la lectura). */
const diaDeReferencia = (
  r: Pick<ReservaDeAloha, 'llegada' | 'pago_visto_en' | 'leida_en'>,
) => r.llegada ?? hoyEnChile(new Date(r.pago_visto_en ?? r.leida_en));

export const filasPorBoletear = (
  reservas: ReservaDeAloha[],
  boleteado: Map<string, BoleteadoDeLaReserva>,
  hoy: string,
): FilaPorBoletear[] =>
  reservas
    .map((r) => {
      const motivo = motivoDeLaFila(r, hoy);
      const b = conLoDeFuera(r, boleteado.get(r.reserva_id));
      const porBoletear = porBoletearDe(r.pagado, b.monto);
      // Boleteado de más, sin contar el $1 del redondeo de una factura.
      const revisar = b.monto > r.pagado + (porBoletear === 0 ? 1 : 0);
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
        motivo,
        atrasada: porBoletear > 0 && diaDeReferencia(r) < hoy,
        revisar,
      };
    })
    // Lo pagado de $1 o menos no se boletea (Felipe, 01-12-2026: «no se
    // boletea 1 peso»): son las cabañas de un grupo cobradas en el evento.
    // Lo que espera el check-in no aparece; lo boleteado de más o en camino
    // se ve siempre, para no esconder un documento ya pedido.
    .filter(
      (f) =>
        (f.por_boletear > 0 && f.pagado > 1 && f.motivo !== null) ||
        f.revisar ||
        f.en_camino,
    );
