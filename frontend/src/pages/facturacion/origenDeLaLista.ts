import type {
  DocumentoDeLaLista,
  OrigenDelDocumento,
} from "../../services/documentosTributarios.service";
import type { TipoDelFiltro } from "./filtrosDeLaLista";

/**
 * LAS PESTAÑAS POR ORIGEN DE «DOCUMENTOS» (doc 19 §9.70, sprint b; Felipe:
 * *"ok, vamos con el 2"*). Una sola lista puesta en cuatro lugares:
 * Eventos, Cabañas, Recepción y Todo (el período completo, para el
 * contador, con los «Sin origen»). El origen lo marca el motor.
 */

export type PestanaDeOrigen = "eventos" | "cabanas" | "recepcion" | "todo";

export const PESTANAS: { value: PestanaDeOrigen; label: string }[] = [
  { value: "eventos", label: "Eventos" },
  { value: "cabanas", label: "Cabañas" },
  { value: "recepcion", label: "Recepción" },
  { value: "todo", label: "Todo" },
];

/** ¿Va en la pestaña? Todo lleva todo. */
export const delOrigen = (
  d: { origen?: OrigenDelDocumento },
  p: PestanaDeOrigen,
) => p === "todo" || d.origen === p;

/** Los tipos de fábrica de cada pestaña. Todo, el de antes (facturas con
 *  sus notas, Felipe 09-12). Las demás, todos (Felipe: *"que Evento
 *  muestre todo de entrada"*; en Cabañas y Recepción casi todo es boleta). */
export const tiposDeFabricaDe = (p: PestanaDeOrigen): TipoDelFiltro[] =>
  p === "todo" ? ["33", "61", "56"] : [];

export const cuantosPorPestana = (docs: readonly DocumentoDeLaLista[]) => {
  const n: Record<PestanaDeOrigen, number> = {
    eventos: 0,
    cabanas: 0,
    recepcion: 0,
    todo: docs.length,
  };
  for (const d of docs)
    if (d.origen && d.origen !== "sin_origen") n[d.origen]++;
  return n;
};
