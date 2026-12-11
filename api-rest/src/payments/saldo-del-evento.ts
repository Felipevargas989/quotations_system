// EL SALDO DEL EVENTO — UNA SOLA CUENTA (doc 14 §Ordenar pagos, «Pagaron de
// más», punto 9; Felipe, 11-12-2026). La usan el motor (el portal del
// cliente) y la pantalla (Post-Venta: la lista, sus totales, sus filtros y
// la cabecera del evento) por el alias `@saldo`, como `@dinero`. Por eso
// este archivo no importa nada: lo compilan las dos apps.
//
// Lo que cuenta para el precio del evento es lo pagado, menos lo ya
// devuelto al cliente, menos lo que se cobró como adicional (la varita y
// «Registrar pago»). Con un adicional de $50.000 el evento queda en $0 y
// 100 %, no en «Saldo $-50.000» y 103 %: un saldo negativo significa una
// sola cosa, plata que sobra sin decidir o por devolver (Felipe: «vamos
// con tu recomendación»).

export interface PlataDelEvento {
  /** Lo que cuesta el evento (`total_amount`). */
  total: number;
  /** Lo pagado bruto: la suma de los abonos del cliente. */
  pagado: number;
  /** Los reembolsos ya devueltos (`refunds.is_paid`). */
  reembolsado: number;
  /** Lo cobrado como adicional (migraciones 241 y 242). */
  adicional: number;
}

export interface SaldoDelEvento {
  /** Lo pagado que cuenta para el precio del evento. */
  neto: number;
  /** Lo que falta: positivo, por cobrar; negativo, sobra. */
  saldo: number;
  /** Lo neto sobre el total, redondeado (0 si el total es 0). */
  porcentaje: number;
}

export function saldoDelEvento(plata: PlataDelEvento): SaldoDelEvento {
  const total = Number(plata.total) || 0;
  const neto =
    (Number(plata.pagado) || 0) -
    (Number(plata.reembolsado) || 0) -
    (Number(plata.adicional) || 0);
  return {
    neto,
    saldo: total - neto,
    porcentaje: total > 0 ? Math.round((neto / total) * 100) : 0,
  };
}
