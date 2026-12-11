// EL SALDO DEL EVENTO — UNA SOLA CUENTA (doc 14 §Ordenar pagos, «Pagaron de
// más», puntos 9 y 10; Felipe, 11-12-2026). La usan el motor (el portal del
// cliente y la cascada del plan cuando cambia el total) y la pantalla
// (Post-Venta: la lista, sus totales, sus filtros, la cabecera, el aviso de
// Servicios y el reembolso al anular) por el alias `@saldo`, como `@dinero`.
// Por eso este archivo no importa nada: lo compilan las dos apps.
//
// EL ADICIONAL ES PARTE DEL EVENTO (Felipe, 11-12-2026): «un cliente que
// nos pidió una botella de vino, se la vendimos en 30 lucas (…) pasa a ser
// parte íntegra del evento y se trata con las mismas políticas de
// reembolsos, de pago y de cobranza (…). Tiremos todo a la misma juguera».
// Entonces:
// - el precio del evento es el total de la cotización MÁS lo cobrado como
//   adicional (la varita y «Registrar pago», migraciones 241 y 242);
// - lo pagado es lo abonado menos lo ya devuelto al cliente (el adicional
//   adentro);
// - el saldo es precio menos pagado: con un adicional de $50.000 el evento
//   queda en $0 y 100 %, y un saldo negativo es solo plata que sobra sin
//   decidir o por devolver;
// - lo que cubre la cotización (las cuotas del plan, que suman el total sin
//   el adicional) es lo pagado menos el adicional: con eso la cascada y el
//   aviso de Servicios, al bajar el total, devuelven solo lo que de verdad
//   sobra y no el adicional.

export interface PlataDelEvento {
  /** Lo que cuesta la cotización (`total_amount`, o la suma del plan). */
  total: number;
  /** Lo pagado bruto: la suma de los abonos del cliente. */
  pagado: number;
  /** Los reembolsos ya devueltos (`refunds.is_paid`). */
  reembolsado: number;
  /** Lo cobrado como adicional (migraciones 241 y 242). */
  adicional: number;
}

export interface SaldoDelEvento {
  /** El precio del evento: la cotización más lo cobrado como adicional. */
  precio: number;
  /** Lo pagado neto: lo abonado menos lo ya devuelto. */
  neto: number;
  /** Lo que falta: positivo, por cobrar; negativo, sobra. */
  saldo: number;
  /** Lo pagado sobre el precio, redondeado (0 si el precio es 0). */
  porcentaje: number;
  /** Lo pagado que cubre la cotización (sin el adicional): las cuotas. */
  cubreLaCotizacion: number;
}

export function saldoDelEvento(plata: PlataDelEvento): SaldoDelEvento {
  const total = Number(plata.total) || 0;
  const adicional = Number(plata.adicional) || 0;
  const precio = total + adicional;
  const neto = (Number(plata.pagado) || 0) - (Number(plata.reembolsado) || 0);
  return {
    precio,
    neto,
    saldo: precio - neto,
    porcentaje: precio > 0 ? Math.round((neto / precio) * 100) : 0,
    cubreLaCotizacion: neto - adicional,
  };
}

/**
 * LA PLATA QUE YA NO ES DE LAS CUOTAS (revisión del 11-12-2026, falla 2).
 * Lo abonado que no paga ninguna cuota: lo cobrado como adicional y lo que
 * es reembolso (pendiente o devuelto), salvo lo que las cuotas ya traen
 * adentro. Una rebaja con todo pagado deja las cuotas en lo pagado (más
 * que el total) y su reembolso queda DENTRO de ellas: eso es el exceso de
 * las cuotas sobre el total. Al anular, lo pagado es el 100 % y no queda
 * nada fuera. El llenado deja esta plata aparte, sobre una cuota ya
 * cubierta, para que nunca pague una cuota nueva ni una que creció.
 */
export function plataFueraDeLasCuotas(evento: {
  /** Lo que suman las cuotas vivas (sin las pagadas por fuera). */
  cuotas: number;
  /** El total de la cotización, menos las cuotas pagadas por fuera. */
  total: number;
  /** Todos los reembolsos de la cotización, pendientes o devueltos. */
  reembolsos: number;
  /** Lo cobrado como adicional. */
  adicional: number;
  /** Un evento anulado: lo pagado es el 100 %. */
  cancelada?: boolean;
}): number {
  if (evento.cancelada) return 0;
  const adentro = Math.max(
    0,
    (Number(evento.cuotas) || 0) - (Number(evento.total) || 0),
  );
  return Math.max(
    0,
    (Number(evento.reembolsos) || 0) +
      (Number(evento.adicional) || 0) -
      adentro,
  );
}
