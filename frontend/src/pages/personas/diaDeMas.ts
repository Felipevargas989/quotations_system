import type { Asignacion, Persona } from "../../types/people.types";
import { esDiaLibre } from "../../utils/diaLibre";
import { esPlanificacion } from "./estadoDelPago";

/**
 * EL DÍA QUITADO Y EL DÍA DE MÁS (Felipe, 10-12-2026 — doc 10 §26).
 *
 * El caso: Alejandra, planta de cocina con libres martes y miércoles,
 * cambió el jueves por el martes. Camila le agregó el martes y le quitó
 * el jueves. Después hubo que llamarla igual el jueves, para un evento,
 * y el buscador del evento no la mostraba: miraba su semana de la ficha
 * («el jueves trabaja») y no que ese jueves ya se lo habían quitado.
 *
 * Sus reglas: «lo que debería filtrar el buscador es si está en su
 * calendario de planta» — con jornada de planta ese día no se ofrece;
 * sin ella (su libre, o un día que le quitaron) se ofrece y entra al
 * evento como freelance. Y si vuelve a su día quitado SIN evento, la
 * semana queda con un día de más: ahí se pregunta planta o freelance,
 * porque eso decide cómo se le paga (hora extra o día aparte).
 */

const iso = (d: string | null | undefined) => String(d ?? "").slice(0, 10);

const diaMas = (dia: string, n: number) =>
  new Date(Date.parse(`${dia}T00:00:00Z`) + n * 86_400_000)
    .toISOString()
    .slice(0, 10);

/** ¿Le quitaron ese día de su jornada de planta? Es la fila dormida
 *  (ajuste 'descansa', migración 89), que solo viene en el staff CRUDO:
 *  `esPlanificacion` la deja fuera de todo lo demás. */
export const tieneElDiaQuitado = (
  jornadas: readonly Asignacion[],
  personId: number,
  dia: string,
): boolean =>
  jornadas.some(
    (a) =>
      a.person_id === personId &&
      a.quotation_id === null &&
      a.ajuste === "descansa" &&
      iso(a.day) === dia,
  );

/**
 * ¿Agregarle ESE día de planta deja su semana (dom a sáb) con más días
 * que los suyos? Se cuentan los días con jornada de planta que ya tiene
 * (sin el que se está agregando) contra los días que le tocan por su
 * ficha. Las jornadas freelance son acuerdos aparte y no cuentan.
 */
export const semanaConUnDiaDeMas = (
  persona: Persona | null | undefined,
  dia: string,
  jornadas: readonly Asignacion[],
): boolean => {
  if (!persona || persona.default_kind !== "planta") return false;
  const domingo = diaMas(dia, -new Date(`${dia}T00:00:00Z`).getUTCDay());
  const semana = [0, 1, 2, 3, 4, 5, 6].map((n) => diaMas(domingo, n));
  const suyos = semana.filter((d) => !esDiaLibre(persona, d)).length;
  const yaTiene = new Set(
    jornadas
      .filter(
        (a) =>
          a.person_id === persona.id &&
          a.kind === "planta" &&
          esPlanificacion(a) &&
          semana.includes(iso(a.day)) &&
          iso(a.day) !== dia,
      )
      .map((a) => iso(a.day)),
  ).size;
  return suyos > 0 && yaTiene >= suyos;
};

/**
 * ¿Quitar esta jornada del staff la deja DORMIDA en el motor, en vez de
 * borrarla? (`removeStaff`): la planta en su día de patrón, salvo el día
 * agregado a mano en su libre. Gemela de la regla del motor: si cambia
 * una, cambia la otra.
 */
export const quedaDormida = (
  fila: Asignacion,
  persona: Persona | null | undefined,
): boolean => {
  if (fila.quotation_id !== null) return false;
  if (fila.kind === "planta" && fila.ajuste !== "trabaja") return true;
  return (
    !!persona &&
    persona.default_kind === "planta" &&
    !esDiaLibre(persona, iso(fila.day))
  );
};
