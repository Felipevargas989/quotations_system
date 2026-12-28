import { nombreDelCanal, type QuienCobra } from 'src/aloha/canales';
import type { ReservaDeAloha } from 'src/aloha/reservas.repository';
import type { MedioDePago } from '../facturas/pago-de-la-factura';
import { sumaAparte, type ConceptoCobrado } from './conceptos';
import {
  yaEnLoDeAntes,
  type Entrada,
  type MotivoPorRevisar,
} from './entrada-automatica';
import { enOtraMoneda } from './por-boletear';

/**
 * EL COBRO DE UNA CABAÑA EN RECEPCIÓN (doc 26 §7; Felipe, 16-12-2026). Puro.
 *
 * *"Debe ser registrar pago… un modal que se abra… dependiendo de la OTA se
 * cobra o no se cobra"*. Cada reserva que llega tiene un cobro por resolver:
 * recepción registra el pago, o ya estaba pagada, o la cobra el canal. El
 * pago registrado es lo que suma en la caja; la boleta sigue sin sumar plata.
 */

/** Desde qué llegada se pide registrar el cobro: el día en que partió. Las
 *  de antes se cobraron sin esto y no se puede saber cómo. */
export const COBRO_DESDE = '2026-12-16';

export interface PagoRegistrado {
  id: number;
  reserva_id: string;
  monto: number;
  /** «Tarjeta»: entró solo desde Aloha y falta decir débito o crédito. */
  medio: MedioDePago | 'tarjeta';
  registrado_en: string;
  registrado_por_nombre: string | null;
  turno_de_caja_id: number | null;
  /** Qué se cobró además del alojamiento (§7.3). */
  conceptos?: ConceptoCobrado[] | null;
  /** §7.5: «aloha», entró solo; sin él, lo registró una persona. */
  origen?: 'aloha' | 'eventia';
  entrada?: Entrada | null;
  motivo?: MotivoPorRevisar | null;
}

export type EstadoDelCobro =
  /** Falta registrar el pago. */
  | 'pendiente'
  /** Registró una parte. */
  | 'parcial'
  /** Lo registró recepción. */
  | 'pagada'
  /** Pagada antes de llegar, o marcada así. */
  | 'ya_pagada'
  /** Se la cobra el canal al huésped, y no quedan extras a la vista. */
  | 'canal';

export interface FilaDeCobro {
  reserva_id: string;
  codigo: string | null;
  cabana: string | null;
  numero: string | null;
  huesped: string | null;
  llegada: string | null;
  salida: string | null;
  llego: boolean;
  canal: string | null;
  canal_nombre: string | null;
  quien: QuienCobra | null;
  total: number;
  moneda: string;
  /** El total en su moneda, si no son pesos: va redondeado. */
  pagado_antes: number;
  /** Lo pagado en recepción, sin lo que ya va en `pagado_antes`. */
  registrado: number;
  /** De eso, lo comprado en recepción (§7.3): no paga la reserva. */
  aparte: number;
  /** Nulo en otra moneda: los pesos los escribe quien cobra. */
  falta: number | null;
  estado: EstadoDelCobro;
  pagos: Omit<PagoRegistrado, 'reserva_id'>[];
}

/** El canal cobró el alojamiento y quedó un saldo: son los extras (tinaja,
 *  tablita) y los cobra recepción. En otra moneda no se sabe: la diferencia
 *  puede ser el cambio. Sin nada pagado en Aloha, el saldo es del canal. */
const quedanExtras = (antes: number, falta: number | null) =>
  antes > 0 && (falta ?? 0) > 0;

export const estadoDelCobro = (
  r: ReservaDeAloha,
  registrado: number,
  quien: QuienCobra | null,
): { estado: EstadoDelCobro; falta: number | null } => {
  const antes = r.pagado_antes ?? 0;
  const falta = enOtraMoneda(r)
    ? null
    : Math.max(0, r.total - antes - registrado);
  const cerrado = !!r.cobro_cerrado_en;
  const estado: EstadoDelCobro =
    registrado > 0
      ? cerrado || falta === 0
        ? 'pagada'
        : 'parcial'
      : cerrado || antes >= r.total
        ? 'ya_pagada'
        : quien === 'canal' && !quedanExtras(antes, falta)
          ? 'canal'
          : 'pendiente';
  return { estado, falta };
};

const LLEGO = new Set(['checked_in', 'checked_out']);
const POR_LLEGAR = new Set(['confirmed', 'pending']);

/** ¿Le toca cobro hoy? Llegó (check-in), o debería llegar y todavía no se
 *  va. Los bloqueos a $0 (grupos de Eventia) y a $1 no se cobran. */
export const leTocaCobro = (r: ReservaDeAloha, hoy: string) => {
  if (!r.llegada || r.llegada < COBRO_DESDE || r.total <= 1) return false;
  if (LLEGO.has(r.estado ?? '')) return true;
  return (
    POR_LLEGAR.has(r.estado ?? '') &&
    r.llegada <= hoy &&
    (r.salida ?? '') >= hoy
  );
};

/** Cuántos días muestra «Próximos check-in» (Felipe, 16-12-2026). */
export const DIAS_PROXIMOS = 14;

/** ¿Llega en los próximos días? Solo para mirar. Sin los bloqueos de grupos
 *  ($0 o $1); la recién anotada en $0 entra cuando se lee en Aloha. */
export const esProxima = (r: ReservaDeAloha, hoy: string, hasta: string) =>
  POR_LLEGAR.has(r.estado ?? '') &&
  !!r.llegada &&
  r.llegada > hoy &&
  r.llegada <= hasta &&
  r.total > 1;

export const filaDeCobro = (
  r: ReservaDeAloha,
  pagos: PagoRegistrado[],
  reglas: ReadonlyMap<string, QuienCobra>,
): FilaDeCobro => {
  const suyos = pagos.filter((p) => p.reserva_id === r.reserva_id);
  const registrado = suyos
    .filter((p) => !yaEnLoDeAntes(r, p))
    .reduce((s, p) => s + p.monto, 0);
  const aparte = suyos.reduce((s, p) => s + sumaAparte(p.conceptos), 0);
  const quien = r.canal ? (reglas.get(r.canal) ?? null) : null;
  return {
    reserva_id: r.reserva_id,
    codigo: r.codigo,
    cabana: r.cabana,
    numero: r.numero,
    huesped: r.huesped,
    llegada: r.llegada,
    salida: r.salida,
    llego: LLEGO.has(r.estado ?? ''),
    canal: r.canal ?? null,
    canal_nombre: r.canal ? nombreDelCanal(r.canal) : null,
    quien,
    total: r.total,
    moneda: r.moneda || 'CLP',
    pagado_antes: r.pagado_antes ?? 0,
    registrado,
    aparte,
    ...estadoDelCobro(r, registrado - aparte, quien),
    pagos: suyos.map((p) => ({
      id: p.id,
      monto: p.monto,
      medio: p.medio,
      registrado_en: p.registrado_en,
      registrado_por_nombre: p.registrado_por_nombre,
      turno_de_caja_id: p.turno_de_caja_id,
      conceptos: p.conceptos ?? null,
      origen: p.origen ?? 'eventia',
      entrada: p.entrada ?? null,
      motivo: p.motivo ?? null,
    })),
  };
};

/** Lo que falta siempre; lo resuelto, mientras sea de hoy (para corregir) o
 *  su pago esté en la caja abierta. Lo que falta va primero. */
export const filasDeCobro = (
  reservas: ReservaDeAloha[],
  pagos: PagoRegistrado[],
  reglas: ReadonlyMap<string, QuienCobra>,
  hoy: string,
  turno: number | null,
): FilaDeCobro[] => {
  const falta = (f: FilaDeCobro) =>
    f.estado === 'pendiente' || f.estado === 'parcial';
  return reservas
    .filter((r) => leTocaCobro(r, hoy))
    .map((r) => filaDeCobro(r, pagos, reglas))
    .filter(
      (f) =>
        falta(f) ||
        f.llegada === hoy ||
        (turno != null && f.pagos.some((p) => p.turno_de_caja_id === turno)),
    )
    .sort(
      (a, b) =>
        Number(falta(b)) - Number(falta(a)) ||
        (a.llegada ?? '').localeCompare(b.llegada ?? ''),
    );
};

/** «Próximos check-in», la que llega antes primero. */
export const proximosCheckIn = (
  reservas: ReservaDeAloha[],
  pagos: PagoRegistrado[],
  reglas: ReadonlyMap<string, QuienCobra>,
  hoy: string,
  hasta: string,
): FilaDeCobro[] =>
  reservas
    .filter((r) => esProxima(r, hoy, hasta))
    .map((r) => filaDeCobro(r, pagos, reglas))
    .sort(
      (a, b) =>
        (a.llegada ?? '').localeCompare(b.llegada ?? '') ||
        (a.codigo ?? '').localeCompare(b.codigo ?? ''),
    );

/** El medio de los pagos registrados, si fue uno solo: la boleta parte con
 *  él y no se elige dos veces. */
export const medioCobrado = (
  pagos: Pick<PagoRegistrado, 'medio'>[],
): MedioDePago | null => {
  const medios = new Set(pagos.map((p) => p.medio));
  const [unico] = medios;
  // «Tarjeta» no sirve para la boleta: hay que elegir débito o crédito.
  return medios.size === 1 && unico !== 'tarjeta' ? unico : null;
};
