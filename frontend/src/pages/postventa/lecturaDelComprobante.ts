import type { LecturaDelComprobante } from "../../services/payments.service";
import type { CamposDelRegistro } from "./FormularioDeRegistro";

/**
 * LO QUE BELIA LEYÓ DEL COMPROBANTE, SOBRE EL FORMULARIO (doc 20 §27,
 * Felipe 10-12-2026). Puro: decide qué campos se llenan.
 *
 * - Solo monto, fecha y medio, y solo si BelIA leyó algo.
 * - Nunca pisa un campo que la persona escribió a mano (`aMano`).
 * - El monto NO se recorta al saldo: si lo supera, `superaElSaldo` y la
 *   pantalla avisa en ámbar.
 */
export type CampoLeido = "monto" | "fecha" | "medio";

export interface MezclaDeLaLectura {
  campos: CamposDelRegistro;
  /** Los que llenó BelIA ahora: van marcados «BelIA lo leyó». */
  propuestos: CampoLeido[];
  superaElSaldo: boolean;
}

export function mezclarLectura(
  campos: CamposDelRegistro,
  lectura: LecturaDelComprobante,
  aMano: ReadonlySet<CampoLeido>,
  saldo: number,
): MezclaDeLaLectura {
  const p = lectura.propuesta;
  if (!p) return { campos, propuestos: [], superaElSaldo: false };
  const nuevos: Partial<Record<CampoLeido, number | string>> = {};
  if (p.monto && p.monto > 0 && !aMano.has("monto")) nuevos.monto = p.monto;
  if (p.fecha && !aMano.has("fecha")) nuevos.fecha = p.fecha;
  if (p.medio && !aMano.has("medio")) nuevos.medio = p.medio;
  const propuestos = Object.keys(nuevos) as CampoLeido[];
  const siguiente = { ...campos, ...nuevos } as CamposDelRegistro;
  return {
    campos: siguiente,
    propuestos,
    superaElSaldo:
      propuestos.includes("monto") && siguiente.monto > Math.max(saldo, 0),
  };
}
