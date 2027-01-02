import type {
  EventoPorFacturar,
  FacturaAprobada,
} from "../../services/facturas.service";
import { hoyEnChile } from "../../utils/dates";

// LOS EVENTOS, EN LOS MISMOS TRES BLOQUES QUE LAS CABAÑAS (doc 19 §9.95;
// Felipe, 01-01-2027: *"debería salirme solo lo que ya está realizado"* y
// *"parecido como la de las cabañas, la misma lógica"*): los de hoy, lo por
// facturar y los próximos.

export type BloqueDeEventos = "hoy" | "pendientes" | "proximos";

/** Se factura antes del evento: ya llegó su OC, o ya se aprobó o emitió
 *  una parte. */
const seAdelanta = (e: EventoPorFacturar, aprobados: ReadonlySet<string>) =>
  (e.ordenes ?? []).length > 0 ||
  (e.ocs_sin_leer ?? 0) > 0 ||
  e.facturacion === "parcial" ||
  aprobados.has(e.id);

/** El último día del evento (el de una estadía, el de la salida). */
export const ultimoDia = (e: EventoPorFacturar) => e.fin ?? e.fecha;

export const enBloques = (
  eventos: readonly EventoPorFacturar[],
  aprobadas: readonly FacturaAprobada[] = [],
  hoy: string = hoyEnChile(),
): Record<BloqueDeEventos, EventoPorFacturar[]> => {
  const aprobados = new Set(aprobadas.map((a) => a.quotation_id));
  const r: Record<BloqueDeEventos, EventoPorFacturar[]> = {
    hoy: [],
    pendientes: [],
    proximos: [],
  };
  for (const e of eventos) {
    const fin = ultimoDia(e);
    if (!e.fecha || !fin || fin < hoy) r.pendientes.push(e);
    else if (e.fecha <= hoy) r.hoy.push(e);
    else if (seAdelanta(e, aprobados)) r.pendientes.push(e);
    else r.proximos.push(e);
  }
  return r;
};
