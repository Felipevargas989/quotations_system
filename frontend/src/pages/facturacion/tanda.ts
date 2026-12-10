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
  /** Con lo que abre la fila. */
  inicial: DatosDeLaFila;
  /** Con texto, la fila sale tal como está (lo pidió recepción y el motor
   *  emite lo pedido): no se cambia nada y el texto dice por qué. */
  fija?: string | null;
}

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
