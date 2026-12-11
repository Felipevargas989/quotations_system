import { diaDe } from '../cuotas-que-se-llenan';
import { planOrdenado, type CuotaParaOrdenar } from '../plan-ordenado';
import type { FechaDelComprobante } from '../transferencias-reales';

export type PlanListo = Extract<ReturnType<typeof planOrdenado>, { ok: true }>;

/**
 * La fecha del comprobante (Felipe, 10-12-2026, caso 413): cuando el monto
 * calza y solo difiere la fecha, la CUOTA del pago queda con la fecha del
 * comprobante. La pieza (`payment_transactions.transaction_date`) no se
 * toca: la caja, los análisis y el portal siguen con lo cargado. El orden
 * de los pagos sigue siendo el de lo cargado (`pagosReales`), así
 * `rellenarCuotas` no mueve nada. Si el plan ya estaba ordenado pero una
 * cuota de pago tiene otra fecha, deja de estar «ya ordenado» para que la
 * varita la corrija.
 */
export function conFechaDelComprobante(
  plan: PlanListo,
  fechas: readonly FechaDelComprobante[],
  cuotasDeHoy: readonly CuotaParaOrdenar[],
): PlanListo {
  if (fechas.length === 0) return plan;
  const fechaDe = new Map(fechas.map((f) => [f.grupo, f.comprobante]));
  const pagos = plan.pagos.map((p) =>
    fechaDe.has(p.grupo) ? { ...p, fecha: fechaDe.get(p.grupo)! } : p,
  );
  const cuotas = plan.cuotas.map((c) =>
    c.tipo === 'pago' && c.grupo && fechaDe.has(c.grupo)
      ? { ...c, due_date: fechaDe.get(c.grupo)! }
      : c,
  );
  const fechaQueTiene = (id: string | null) => {
    const hoy = cuotasDeHoy.find((x) => x.id === id);
    return hoy ? diaDe(hoy.due_date as unknown as string) : null;
  };
  const yaOrdenado =
    plan.yaOrdenado &&
    cuotas.every(
      (c) => c.tipo !== 'pago' || fechaQueTiene(c.id) === c.due_date,
    );
  return { ...plan, pagos, cuotas, yaOrdenado };
}
