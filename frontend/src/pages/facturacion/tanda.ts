import type { MedioDePago } from "../../constants/facturacion";
import type { boletearReserva } from "../../services/aloha.service";
import { humanizeApiError } from "../../utils/apiErrors";

// LA TANDA DE BOLETAS DE CABAÑAS (doc 19 §9.77; Felipe, 09-12-2026: *"Ok,
// construirlo en el laboratorio"*). Se emiten de a una con el mismo
// `boletear` de siempre (el motor relee Aloha y revisa el candado en cada
// una) y la tanda se detiene en la primera que falla o queda por
// confirmar: lo emitido queda emitido y lo que sigue no se manda.

export interface DatosDeLaFila {
  medio: MedioDePago | "";
  correo: string;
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
  return null;
};

type Boletear = typeof boletearReserva;

/**
 * Emite las filas en orden, de a una. Avisa cada resultado y se detiene en
 * la primera que no sale o queda por confirmar. Devuelve cuántas salieron
 * y si se detuvo antes del final.
 */
export async function emitirEnTanda(
  filas: readonly { reserva_id: string; datos: DatosDeLaFila }[],
  boletear: Boletear,
  alSalir: (reservaId: string, r: ResultadoDeLaFila) => void,
): Promise<{ salieron: number; detenida: boolean }> {
  let salieron = 0;
  for (const f of filas) {
    try {
      const r = await boletear(f.reserva_id, {
        correo: f.datos.correo.trim(),
        medio_de_pago: f.datos.medio as MedioDePago,
        tipo: "boleta",
      });
      if (r.boleta?.estado === "por_confirmar") {
        alSalir(f.reserva_id, { como: "por_confirmar" });
        return { salieron, detenida: true };
      }
      salieron++;
      alSalir(
        f.reserva_id,
        r.solicitud
          ? { como: "solicitada" }
          : { como: "emitida", folio: r.boleta?.folio ?? null, aviso: r.aviso },
      );
    } catch (e) {
      alSalir(f.reserva_id, {
        como: "error",
        texto: humanizeApiError(e, "No salió."),
      });
      return { salieron, detenida: true };
    }
  }
  return { salieron, detenida: false };
}
