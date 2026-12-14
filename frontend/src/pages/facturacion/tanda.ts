import type { MedioDePago } from "../../constants/facturacion";
import type { Receptor } from "../../services/facturas.service";
import { humanizeApiError } from "../../utils/apiErrors";

// «EMITIR SELECCIONADAS», UNA SOLA TANDA PARA TODAS LAS FUENTES (doc 19
// §9.77 y §9.80; Felipe, 09-12-2026: *"es lo mismo pero en 3 fuentes
// distintas… las mismas piezas gráficas, los mismos comportamientos y la
// misma navegabilidad"*). Cada fila se emite de a una con la emisión de
// siempre de su fuente (el motor revisa el candado en cada una) y la tanda
// se detiene en la primera que falla o queda por confirmar: lo emitido
// queda emitido y lo que sigue no se manda.

export type TipoDeDocumento = "boleta" | "factura";

export interface DatosDeLaFila {
  tipo: TipoDeDocumento;
  medio: MedioDePago | "";
  correo: string;
  /** Solo la factura: a quién va. */
  receptor: Receptor;
  /** Doc 26 §4.3: los pesos cobrados, en la fila que los pide. */
  monto?: number;
}

/** Una fila de la ventana, venga de donde venga. */
export interface FilaParaEmitir {
  id: string;
  /** «Cabaña 3», «Boleta · Cabaña 4»… */
  titulo: string;
  /** La línea chica de abajo (la reserva, lo vendido). */
  detalle?: string | null;
  /** El huésped o el cliente. */
  quien?: string | null;
  monto: number;
  /** Doc 26 §4.3: la reserva en otra moneda. Con texto («US$126,36»), el
   *  monto en pesos se escribe en la ventana. */
  pideMonto?: string | null;
  /** Con lo que abre la fila. */
  inicial: DatosDeLaFila;
  /** Con texto, la fila sale tal como está (lo pidió recepción y el motor
   *  emite lo pedido): no se cambia nada y el texto dice por qué. */
  fija?: string | null;
  /** §9.81: en la fila fija, el medio en palabras («Crédito a 30 días»),
   *  cuando no es uno de los medios de pago. */
  medioTexto?: string | null;
  /** §9.81: sin correo, el teléfono del huésped (de Aloha), para pedírselo. */
  telefono?: string | null;
  /** §9.81 (Eventos): el documento se revisa y aprueba en la misma ventana,
   *  bajo su fila. Solo sale la aprobada. */
  revision?: EstadoDeLaRevision | null;
}

export type EstadoDeLaRevision =
  | { estado: "armando" }
  | { estado: "error"; texto: string }
  | { estado: "por_revisar"; quien?: string | null }
  | { estado: "aprobada"; quien?: string | null };

/** Lo que le falta a una fila para salir, si algo: los datos de la
 *  editable o la revisión del documento (§9.81). */
export const faltaDeLaFila = (
  f: FilaParaEmitir,
  d: DatosDeLaFila,
): string | null => {
  if (f.revision)
    return f.revision.estado === "aprobada"
      ? null
      : f.revision.estado === "armando"
        ? "Armando el documento"
        : f.revision.estado === "error"
          ? "No se pudo armar"
          : "Por revisar";
  if (f.fija) return null;
  const falta = faltaDe(d);
  if (!f.pideMonto || d.monto) return falta;
  return falta
    ? `Falta el monto en pesos. ${falta}`
    : "Falta el monto en pesos";
};

/** Los pesos de la fila: los de su fuente o los escritos (doc 26 §4.3). */
export const montoDeLaFila = (f: FilaParaEmitir, d: DatosDeLaFila): number =>
  f.pideMonto ? (d.monto ?? 0) : f.monto;

export type ResultadoDeLaFila =
  | { como: "emitida"; folio: number | null; aviso?: string | null }
  | { como: "solicitada" }
  | { como: "por_confirmar" }
  | { como: "error"; texto: string };

const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Lo que le falta a la fila para salir; vacío si está lista. */
export const faltaDe = (d: DatosDeLaFila): string | null => {
  const sinCorreo = !CORREO.test(d.correo.trim());
  if (!d.medio && sinCorreo) return "Falta el medio de pago y el correo";
  if (!d.medio) return "Falta el medio de pago";
  if (sinCorreo)
    return d.correo.trim() ? "Ese correo no es válido" : "Falta el correo";
  if (
    d.tipo === "factura" &&
    (!d.receptor.rut.trim() || !d.receptor.razon_social.trim())
  )
    return "Falta el RUT y la razón social";
  return null;
};

/** «2 boletas y 1 factura». */
export const cuantos = (tipos: readonly TipoDeDocumento[]) => {
  const b = tipos.filter((t) => t === "boleta").length;
  const f = tipos.length - b;
  const partes = [
    b ? `${b} ${b === 1 ? "boleta" : "boletas"}` : "",
    f ? `${f} ${f === 1 ? "factura" : "facturas"}` : "",
  ].filter(Boolean);
  return partes.length ? partes.join(" y ") : "0 documentos";
};

/**
 * Emite las filas en orden, de a una, con la emisión de su fuente. Avisa
 * cada resultado y se detiene en la primera que no sale o queda por
 * confirmar. Devuelve cuántas salieron y si se detuvo antes del final.
 */
export async function emitirEnTanda(
  filas: readonly { id: string; datos: DatosDeLaFila }[],
  emitirUna: (id: string, datos: DatosDeLaFila) => Promise<ResultadoDeLaFila>,
  alSalir: (id: string, r: ResultadoDeLaFila) => void,
): Promise<{ salieron: number; detenida: boolean }> {
  let salieron = 0;
  for (const f of filas) {
    try {
      const r = await emitirUna(f.id, f.datos);
      alSalir(f.id, r);
      if (r.como === "por_confirmar" || r.como === "error")
        return { salieron, detenida: true };
      salieron++;
    } catch (e) {
      alSalir(f.id, { como: "error", texto: humanizeApiError(e, "No salió.") });
      return { salieron, detenida: true };
    }
  }
  return { salieron, detenida: false };
}
