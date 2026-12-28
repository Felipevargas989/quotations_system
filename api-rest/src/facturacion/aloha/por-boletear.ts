import type { ReservaDeAloha } from 'src/aloha/reservas.repository';
import { hoyEnChile } from '../../oportunidades/analisis/comun';
import type { LineaDeDetalle, Receptor } from '../archivo/tipos';
import type { DtePedido } from '../facturas/borrador';
import type { MedioDePago } from '../facturas/pago-de-la-factura';
import { sumaAparte, sumaDe, type ConceptoCobrado } from './conceptos';
import { yaEnLoDeAntes } from './entrada-automatica';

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
 * - §4.3 (14-12-2026): la reserva en otra moneda (Booking manda dólares) no
 *   tiene monto en pesos: lo escribe quien emite, según el voucher.
 */

/** Lo que ya va boleteado de una reserva, y si hay una boleta en camino
 *  (una solicitud por aprobar o una boleta enviándose). */
export interface BoleteadoDeLaReserva {
  monto: number;
  enCamino: boolean;
  /** Cuándo se pidió o emitió el último documento que cuenta. */
  ultimo?: string | null;
  /** El tipo de ese último: 39 boleta, 33 factura. */
  tipo?: number | null;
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
  /** En pesos; 0 si la reserva está en otra moneda (§4.3). */
  por_boletear: number;
  /** Doc 26 §4.3: la moneda de la reserva y lo pagado en ella. */
  moneda: string;
  pagado_en_moneda: number | null;
  /** Falta boletear y los pesos los escribe quien emite. */
  pide_monto: boolean;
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

/** La reserva está en otra moneda: sus montos no son pesos (doc 26 §4.3). */
export const enOtraMoneda = (r: Pick<ReservaDeAloha, 'moneda'>) =>
  (r.moneda || 'CLP') !== 'CLP';

/**
 * Doc 26 §4.3: ¿falta el documento de una reserva en otra moneda? No se
 * puede restar pesos de dólares: falta si tiene algo pagado y no hay
 * documento, o si entró un pago después del último.
 */
export const faltaEnOtraMoneda = (
  r: Pick<ReservaDeAloha, 'pagado' | 'pago_visto_en'>,
  b: BoleteadoDeLaReserva,
): boolean => {
  if (r.pagado <= 0) return false;
  if (b.monto <= 0) return true;
  if (!r.pago_visto_en || !b.ultimo) return false;
  return Date.parse(r.pago_visto_en) > Date.parse(b.ultimo);
};

/** Un pago registrado en recepción, con lo que compró aquí. */
interface PagoParaElDocumento {
  reserva_id: string;
  monto: number;
  registrado_en: string;
  conceptos?: ConceptoCobrado[] | null;
  origen?: 'aloha' | 'eventia';
}

/**
 * LO PAGADO, CON LO QUE REGISTRÓ RECEPCIÓN (doc 26 §7.1; Felipe,
 * 16-12-2026). El mismo pago puede estar en Eventia, en Aloha o en los dos, y
 * Aloha no dice cuál es cuál. Nunca se suman: manda EL MAYOR de dos cuentas,
 *   - lo que Aloha muestra pagado hoy;
 *   - lo pagado antes de llegar (no pasa por recepción) más lo registrado,
 *     sin pasar del total de la reserva.
 * Si un pago del día está solo en Aloha y otro solo en Eventia, se pide el
 * mayor y el resto aparece al anotarlo en Aloha: se equivoca hacia menos,
 * nunca hacia más.
 *
 * Lo comprado en recepción (§7.3) no está en Aloha: se suma aparte. Si Aloha
 * muestra pagado más que el total, ese exceso es lo mismo y no se repite.
 *
 * En otra moneda no se comparan pesos con dólares. Sin nada pagado antes, lo
 * registrado son los pesos del voucher: se boletean esos. Con algo pagado
 * antes, los pesos los escribe quien emite (§4.3), y vuelve a la lista solo
 * por un pago registrado después del documento, no al anotarlo en Aloha.
 */
export const conLoRegistrado = (
  r: ReservaDeAloha,
  pagos: PagoParaElDocumento[],
): ReservaDeAloha => {
  // §7.5: lo que entró solo antes de la llegada ya está en `pagado_antes`.
  const suyos = pagos.filter(
    (p) => p.reserva_id === r.reserva_id && !yaEnLoDeAntes(r, p),
  );
  const registrado = suyos.reduce((s, p) => s + p.monto, 0);
  if (registrado <= 0) return r;
  const aparte = suyos.reduce((s, p) => s + sumaAparte(p.conceptos), 0);
  const deLaReserva = registrado - aparte;
  const antes = r.pagado_antes ?? 0;
  if (!enOtraMoneda(r)) {
    const pagado = Math.max(
      r.pagado,
      Math.min(r.total, Math.max(r.pagado, antes + deLaReserva)) + aparte,
    );
    const total = r.total + aparte;
    return { ...r, total, pagado, saldo: Math.max(0, total - pagado) };
  }
  // Solo compras, con dólares ya pagados en Aloha: los pesos se escriben.
  if (antes <= 0 && (deLaReserva > 0 || r.pagado <= 0))
    return {
      ...r,
      moneda: 'CLP',
      pagado_en_moneda: null,
      total: registrado,
      pagado: registrado,
      saldo: 0,
    };
  return {
    ...r,
    pago_visto_en: [
      ...suyos.map((p) => p.registrado_en),
      ...(deLaReserva <= 0 && r.pago_visto_en ? [r.pago_visto_en] : []),
    ].reduce((a, b) => (Date.parse(a) >= Date.parse(b) ? a : b)),
  };
};

/** Cuántos pesos puede valer uno, para atajar un cero de más o de menos. */
const PESOS_POSIBLES: Record<string, readonly [number, number]> = {
  USD: [500, 2000],
  EUR: [500, 2500],
};

/** Lo que está mal en los pesos escritos, o nada si sirven. */
export const problemaDelMonto = (
  r: Pick<ReservaDeAloha, 'moneda' | 'pagado_en_moneda'>,
  monto: number | null | undefined,
  yaBoleteado: number,
): string | null => {
  const pagado = r.pagado_en_moneda ?? 0;
  const cuanto = `${r.moneda} ${pagado.toLocaleString('es-CL')}`;
  if (!monto || monto <= 0)
    return `Esta reserva está en otra moneda (${cuanto}): escribe el monto cobrado en pesos, el del voucher. Si no ves dónde, recarga la página.`;
  const rango = PESOS_POSIBLES[r.moneda];
  if (rango && pagado > 0) {
    const pesos = `$${monto.toLocaleString('es-CL')}`;
    if (monto > pagado * rango[1])
      return `${pesos} es mucho para ${cuanto}: revisa el monto del voucher.`;
    // Con algo ya boleteado puede ser un pago chico: sin piso.
    if (yaBoleteado <= 0 && monto < pagado * rango[0])
      return `${pesos} es muy poco para ${cuanto}: va en pesos, el monto del voucher.`;
  }
  return null;
};

/** La factura de una reserva (doc 26 §4.1): al contado, con el
 *  monto con IVA y la marca de la reserva. */
export const facturaDeLaReserva = (
  r: Pick<
    ReservaDeAloha,
    'reserva_id' | 'numero' | 'cabana' | 'codigo' | 'llegada' | 'salida'
  >,
  monto: number,
  d: {
    receptor: Receptor;
    correo: string | null;
    medioDePago: MedioDePago;
    /** Con los extras aparte (§7.3); sin ellas, una sola. */
    lineas?: LineaDeDetalle[];
  },
): DtePedido => {
  return {
    tipo: 33,
    orden_de_compra_id: null,
    receptor: { ...d.receptor, correo: d.receptor.correo || d.correo },
    lineas: (d.lineas ?? [lineaDeLaReserva(r, monto)]).map((l) => ({
      descripcion: l.descripcion,
      descripcion_larga: null,
      cantidad: l.cantidad,
      precio: l.precio,
      ...(l.tarifario_id != null ? { tarifario_id: l.tarifario_id } : {}),
    })),
    referencias: [],
    pedir_siempre: [],
    forma_de_pago: 1,
    plazo_dias: null,
    medio_de_pago: d.medioDePago,
    aloha_reserva_id: r.reserva_id,
  };
};

export const elMasNuevo = (
  a: string | null | undefined,
  b: string | null | undefined,
): string | null => {
  if (!a || !b) return a ?? b ?? null;
  return Date.parse(a) >= Date.parse(b) ? a : b;
};

/** Lo boleteado en Eventia más lo dado por boleteado fuera («Ya está
 *  boleteada», doc 26 §4.2, migración 226). */
export const conLoDeFuera = (
  r: Pick<ReservaDeAloha, 'boleteado_fuera' | 'boleteado_fuera_en'>,
  b: BoleteadoDeLaReserva | undefined,
): BoleteadoDeLaReserva => ({
  monto: (b?.monto ?? 0) + (r.boleteado_fuera ?? 0),
  enCamino: b?.enCamino ?? false,
  ultimo: elMasNuevo(b?.ultimo, r.boleteado_fuera_en),
  tipo: b?.tipo ?? null,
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
      const otra = enOtraMoneda(r);
      const pideMonto = otra && faltaEnOtraMoneda(r, b);
      const porBoletear = otra ? 0 : porBoletearDe(r.pagado, b.monto);
      // Boleteado de más, sin contar el $1 del redondeo de una factura. En
      // otra moneda no se comparan: solo si ya no queda nada pagado.
      const revisar = otra
        ? b.monto > 0 && r.pagado <= 0
        : b.monto > r.pagado + (porBoletear === 0 ? 1 : 0);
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
        moneda: r.moneda || 'CLP',
        pagado_en_moneda: r.pagado_en_moneda ?? null,
        pide_monto: pideMonto,
        en_camino: b.enCamino,
        motivo,
        atrasada: (porBoletear > 0 || pideMonto) && diaDeReferencia(r) < hoy,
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
        (f.pide_monto && f.motivo !== null) ||
        f.revisar ||
        f.en_camino,
    );

/** Cómo va el documento de una cabaña, para la fila de recepción. */
export interface DocumentoDeLaReserva {
  /** Los pesos por pedir; 0 si no hay nada, o si aún no le toca. */
  por_pedir: number;
  /** En otra moneda con un abono previo: los pesos se escriben. */
  pide_monto: boolean;
  en_camino: boolean;
  boleteado: number;
  /** Lo pagado en pesos, con lo registrado en recepción. */
  pagado: number;
  /** 39 boleta, 33 factura; nulo si se hizo fuera de Eventia. */
  tipo: number | null;
}

/**
 * Doc 26 §7.2 (Felipe, 16-12-2026: *"registrar pago y solicitar documentos
 * debería ser el mismo paso"*). La misma cuenta de «Por boletear», con una
 * diferencia: con el pago registrado en recepción el documento se puede
 * pedir ya, aunque Aloha todavía no marque el check-in.
 */
export const documentoDeLaReserva = (
  reserva: ReservaDeAloha,
  pagos: PagoParaElDocumento[],
  boleteado: BoleteadoDeLaReserva | undefined,
  hoy: string,
): DocumentoDeLaReserva => {
  const r = conLoRegistrado(reserva, pagos);
  const b = conLoDeFuera(r, boleteado);
  const otra = enOtraMoneda(r);
  const leToca =
    motivoDeLaFila(r, hoy) !== null ||
    pagos.some((p) => p.reserva_id === r.reserva_id && !yaEnLoDeAntes(r, p));
  return {
    por_pedir: leToca && !otra ? porBoletearDe(r.pagado, b.monto) : 0,
    pide_monto: leToca && otra && faltaEnOtraMoneda(r, b),
    en_camino: b.enCamino,
    boleteado: b.monto,
    pagado: otra ? 0 : r.pagado,
    tipo: b.tipo ?? null,
  };
};

/**
 * Las líneas de la boleta o factura: el alojamiento y cada extra. Suman el
 * monto del motor. Si los extras no caben en él (un pago de Aloha que se
 * cruzó, los pesos escritos a mano), va todo en una, como antes. Con algo ya
 * emitido, $1 es el redondeo de la factura (§4.1) y no es una línea.
 */
export const lineasDeLaReserva = (
  r: Parameters<typeof lineaDeLaReserva>[0] &
    Pick<ReservaDeAloha, 'numero' | 'cabana'>,
  monto: number,
  extras: ConceptoCobrado[] = [],
  boleteado = 0,
): LineaDeDetalle[] => {
  const resto = monto - sumaDe(extras);
  const redondeo = boleteado > 0 && Math.abs(resto) <= 1;
  if (!extras.length || (resto < 0 && !redondeo))
    return [lineaDeLaReserva(r, monto)];
  const deLaCabana = ` · ${cabanaCorta(r)}`;
  return [
    ...(resto > 0 && !redondeo ? [lineaDeLaReserva(r, resto)] : []),
    ...extras.map((e) => ({
      descripcion: `${e.nombre.slice(0, 80 - deLaCabana.length)}${deLaCabana}`,
      cantidad: e.cantidad,
      precio: e.precio,
      ...(e.tarifario_id != null ? { tarifario_id: e.tarifario_id } : {}),
    })),
  ];
};
