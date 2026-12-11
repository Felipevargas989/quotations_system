import { api, apiRequest } from "./api";
import { devolverAPorFacturar } from "./facturas.service";

// LAS NOTAS DE VENTA DE «EMITIDOS» (doc 19 §9.84; Felipe, 11-12-2026,
// maqueta 2 aprobada). Lo marcado «No emitir» en Eventos, Cabañas o
// Recepción: la lista, su PDF (sin folio, solo el total con IVA) y
// «✓ Emitir», que lo devuelve a su lista para emitirlo de verdad.

export type OrigenDeLaNotaDeVenta = "eventos" | "cabanas" | "recepcion";

export interface NotaDeVenta {
  /** De dónde sale la marca (y a qué lista vuelve con «✓ Emitir»). */
  origen: OrigenDeLaNotaDeVenta;
  /** La pestaña donde se ve: la solicitud de una cabaña, en Cabañas. */
  pestana: OrigenDeLaNotaDeVenta;
  /** La cotización, la reserva de Aloha o la solicitud. */
  id: string;
  fecha: string | null;
  /** «Evento #688 · Matrimonio», «Cabaña 4 · reserva AB12». */
  que: string;
  /** «Nota de venta · #688», «Nota de venta · Cabaña 4». */
  titulo: string;
  /** La línea chica: «evento · OC 7781», «2 noches · reserva AB12». */
  detalle: string;
  cliente: string | null;
  total: number;
  marcado_por: string | null;
  marcado_en: string | null;
  /** §9.84: por qué «✓ Emitir» no la devolvería a su lista; nulo si vuelve. */
  noVuelve?: string | null;
}

const base = "/facturacion/notas-de-venta";

export const getNotasDeVenta = async (desde: string, hasta: string) =>
  ((await apiRequest(base, "GET", undefined, { desde, hasta })) ??
    []) as NotaDeVenta[];

/** El PDF, armado cada vez (no se guarda). Si el motor dice que no, su
 *  mensaje viene dentro de un Blob: se lee para que humanizeApiError lo
 *  encuentre (como la pro forma). */
export const pdfDeLaNotaDeVenta = async (
  n: Pick<NotaDeVenta, "origen" | "id">,
): Promise<Blob> => {
  try {
    const r = await api.get<Blob>(
      `${base}/${n.origen}/${encodeURIComponent(n.id)}/pdf`,
      { responseType: "blob" },
    );
    return r.data;
  } catch (e) {
    const respuesta = (e as { response?: { data?: unknown } }).response;
    if (respuesta?.data instanceof Blob) {
      try {
        respuesta.data = JSON.parse(await respuesta.data.text());
      } catch {
        // No era JSON: queda como vino.
      }
    }
    throw e;
  }
};

/** «✓ Emitir»: vuelve a «Por facturar», «Por boletear» o «Por aprobar».
 *  Eventos usa la puerta de siempre («Devolver»). */
export const emitirLaNotaDeVenta = async (
  n: Pick<NotaDeVenta, "origen" | "id">,
) => {
  if (n.origen === "eventos") return devolverAPorFacturar(n.id);
  return apiRequest(
    `${base}/${n.origen}/${encodeURIComponent(n.id)}`,
    "DELETE",
  );
};
