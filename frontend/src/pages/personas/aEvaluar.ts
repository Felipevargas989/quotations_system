import type { Asignacion } from "../../types/people.types";

/**
 * A QUIÉN SE EVALÚA AL CERRAR LA FICHA DE UN EVENTO (doc 10 §21).
 *
 * Felipe, 05-12-2026: «ahora en los eventos no es necesario evaluar al
 * personal de planta» y «que cuando me pida la evaluación solo sea la
 * gente asignada al evento, nadie más».
 *
 * Entra solo quien tiene una jornada de verdad en ESE evento, freelance y
 * con nombre. Quedan fuera:
 * - la planta (también la que la ficha trae para su propina);
 * - las filas «solo propina»: la gente que la ficha trae de un día de
 *   staff o de otro evento del mismo día para el pozo (doc 10 §13). En el
 *   laboratorio, el 05-12-2026, la #413 le pedía estrellas a un staff del
 *   día que no trabajó en el evento;
 * - las filas de otro evento o sin evento, si llegaran;
 * - la silla vacía (no es nadie). Quien se sacó de la ficha porque no
 *   vino ya no tiene fila.
 * Si alguien trabajó el evento un día como freelance y otro como planta
 * (cambió de tipo, doc 10 §12), se evalúa: hubo un día freelance.
 * Las evaluaciones ya guardadas no se tocan.
 */
export function aEvaluar(
  staff: readonly Asignacion[],
  quotationId: string,
): [number, string][] {
  const m = new Map<number, string>();
  for (const a of staff)
    if (
      a.person_id != null &&
      a.quotation_id === quotationId &&
      !a.solo_propina &&
      a.kind !== "planta"
    )
      m.set(a.person_id, a.people?.name ?? "—");
  return [...m.entries()];
}
