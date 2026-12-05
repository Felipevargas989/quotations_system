import type { Asignacion } from "../../types/people.types";

/**
 * A QUIÉN SE EVALÚA AL CERRAR LA FICHA DE UN EVENTO (doc 10 §21).
 * Felipe, 05-12-2026: «ahora en los eventos no es necesario evaluar al
 * personal de planta». Solo el freelance con nombre (la silla vacía no es
 * nadie). Si alguien trabajó el evento un día como freelance y otro como
 * planta (cambió de tipo, doc 10 §12), se evalúa: hubo un día freelance.
 * Las evaluaciones ya guardadas no se tocan.
 */
export function aEvaluar(staff: readonly Asignacion[]): [number, string][] {
  const m = new Map<number, string>();
  for (const a of staff)
    if (a.person_id != null && a.kind !== "planta")
      m.set(a.person_id, a.people?.name ?? "—");
  return [...m.entries()];
}
