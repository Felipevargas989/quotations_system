import type { ReservaDeAlohaApi } from './aloha.client';
import { monedaDe } from './reservas.repository';

/**
 * LOS PAGOS DE ALOHA EN LA CAJA DE RECEPCIÓN (doc 26 §6, 05-12-2026). Puro.
 *
 * Felipe, 05-12: la gente paga la cabaña en recepción, el pago queda en
 * Aloha y la caja de Eventia no lo veía: el cierre quedaba con una «sobra».
 * Cada aviso `booking.payment_registered` trae el `transaction_id` del
 * pago; la reserva leída en la API trae sus pagos con monto y método.
 *
 * Qué cuenta en la caja: `card`, `cash` y, desde el 28-12-2026 (§7.5),
 * `bank_transfer`: la transferencia la anota recepción y la informa al
 * cerrar. `aloha` (el pago web) y `channel` (lo que cobró el canal) no pasan
 * por la caja.
 */

/** Lo que cuenta en la caja: efectivo, transferencia o tarjeta (Aloha no
 *  distingue débito de crédito); nulo = no pasa por la caja de recepción. */
export type MedioDeAloha = 'efectivo' | 'tarjeta' | 'transferencia';

export interface PagoDeAloha {
  pago_id: string;
  monto: number;
  metodo: string;
  medio: MedioDeAloha | null;
}

/** El método de Aloha como medio de la caja. */
export const medioDelMetodo = (metodo: string): MedioDeAloha | null => {
  const m = metodo.trim().toLowerCase();
  if (['cash', 'efectivo'].includes(m)) return 'efectivo';
  if (['bank_transfer', 'transferencia'].includes(m)) return 'transferencia';
  if (
    [
      'card',
      'credit_card',
      'debit_card',
      'tarjeta',
      'pos',
      'terminal',
    ].includes(m)
  )
    return 'tarjeta';
  return null;
};

/** Un monto de Aloha: número, texto con decimales o `{ amount }`. */
const pesos = (v: unknown): number => {
  const crudo =
    v && typeof v === 'object' && 'amount' in v
      ? (v as { amount: unknown }).amount
      : v;
  return Math.round(Number(crudo ?? 0)) || 0;
};

/** El método: texto o `{ value }`. */
const texto = (v: unknown): string => {
  const crudo =
    v && typeof v === 'object' && 'value' in v
      ? (v as { value: unknown }).value
      : v;
  return typeof crudo === 'string' ? crudo.slice(0, 40) : '';
};

/** La moneda del pago, si la dice (`amount.currency` o `currency`); si no,
 *  la de la reserva. Un pago en pesos de una reserva en dólares sí cuenta. */
const monedaDelPago = (p: Record<string, unknown>, r: ReservaDeAlohaApi) => {
  const a = p.amount;
  const suya =
    a && typeof a === 'object' && 'currency' in a
      ? (a as { currency: unknown }).currency
      : p.currency;
  return monedaDe(typeof suya === 'string' ? suya : r.currency);
};

type PagoCrudo = Record<string, unknown>;

/** Los pagos de la reserva, como vengan: `payments` o `transactions`. */
const pagosDe = (r: ReservaDeAlohaApi): PagoCrudo[] => {
  const crudo = r as unknown as Record<string, unknown>;
  for (const campo of ['payments', 'transactions']) {
    const lista = crudo[campo];
    if (Array.isArray(lista))
      return lista.filter((p): p is PagoCrudo => !!p && typeof p === 'object');
  }
  return [];
};

/**
 * El pago `transaccion` de la reserva, o nada si la reserva no lo trae. Un
 * pago de salida (reembolso, `direction` «out») no es un cobro: nada.
 */
export const pagoDeLaReserva = (
  r: ReservaDeAlohaApi,
  transaccion: string,
): PagoDeAloha | null => {
  const p = pagosDe(r).find((x) => x.id === transaccion);
  if (!p) return null;
  if (texto(p.direction) === 'out') return null;
  // Doc 26 §4.3: US$110 no son $110 en la caja.
  if (monedaDelPago(p, r) !== 'CLP') return null;
  const metodo =
    texto(p.method) || texto(p.payment_method) || texto(p.type) || '';
  const monto = pesos(p.amount);
  if (monto <= 0) return null;
  return {
    pago_id: transaccion,
    monto,
    metodo: metodo || 'desconocido',
    medio: medioDelMetodo(metodo),
  };
};

/** El `transaction_id` de un aviso, si lo trae. */
export const transaccionDelAviso = (cuerpo: string): string | null => {
  try {
    const json = JSON.parse(cuerpo) as {
      data?: { transaction_id?: unknown };
    };
    const id = json?.data?.transaction_id;
    return typeof id === 'string' && id.length > 0 && id.length <= 100
      ? id
      : null;
  } catch {
    return null;
  }
};
