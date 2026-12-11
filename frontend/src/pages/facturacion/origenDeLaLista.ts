import type { OrigenDelDocumento } from "../../services/documentosTributarios.service";
import type { TipoDelFiltro } from "./filtrosDeLaLista";

/**
 * EL ORIGEN DE LA LISTA (doc 19 §9.70 y §9.71). Una sola lista puesta en
 * las pestañas de Facturación: Eventos, Cabañas, Recepción y Todo (el
 * período completo, para el contador, con los «Sin origen»). El origen lo
 * marca el motor.
 */

export type PestanaDeOrigen = "eventos" | "cabanas" | "recepcion" | "todo";

/** ¿Va en la pestaña? Todo lleva todo. */
export const delOrigen = (
  d: { origen?: OrigenDelDocumento },
  p: PestanaDeOrigen,
) => p === "todo" || d.origen === p;

/** Los tipos de fábrica de cada pestaña. Todo, el de antes (facturas con
 *  sus notas, Felipe 09-12; y las notas de venta, §9.83). Las demás, todos (Felipe: *"que Evento
 *  muestre todo de entrada"*; en Cabañas y Recepción casi todo es boleta). */
export const tiposDeFabricaDe = (p: PestanaDeOrigen): TipoDelFiltro[] =>
  p === "todo" ? ["33", "61", "56", "nv"] : [];
