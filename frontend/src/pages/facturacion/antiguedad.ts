import { hoyEnChile } from "../../utils/dates";

// LA ANTIGÜEDAD DE LO PENDIENTE (doc 19 §9.74). Felipe todavía no fija
// desde cuántos días un pendiente se marca en rojo: el 7 es de ejemplo y
// vive solo aquí.
export const DIAS_DE_ALERTA = 7;

/** Cuántos días pasaron desde una fecha (AAAA-MM-DD o ISO) hasta hoy en
 *  Chile. Una fecha futura da negativo; sin fecha, null. */
export const diasDesde = (
  fecha: string | null | undefined,
  hoy: string = hoyEnChile(),
): number | null => {
  if (!fecha) return null;
  // Lo que trae hora (la de una solicitud) se pasa al día de Chile; lo que
  // es de día (evento, llegada) ya viene en UTC a medianoche.
  const dia =
    fecha.length > 10 && !fecha.includes("T00:00:00")
      ? new Date(fecha).toLocaleDateString("sv-SE", {
          timeZone: "America/Santiago",
        })
      : fecha.slice(0, 10);
  const ms = Date.parse(`${hoy}T00:00:00Z`) - Date.parse(`${dia}T00:00:00Z`);
  return Number.isNaN(ms) ? null : Math.round(ms / 86_400_000);
};

/** Pasa la alerta: más de `DIAS_DE_ALERTA` días. */
export const esAtrasado = (dias: number | null) =>
  dias != null && dias > DIAS_DE_ALERTA;

/** Lo más antiguo primero (las sin fecha, al final). */
export const masAntiguosPrimero = <T>(
  lista: readonly T[],
  fechaDe: (x: T) => string | null | undefined,
): T[] =>
  [...lista].sort((a, b) => {
    const fa = fechaDe(a) ?? "9999";
    const fb = fechaDe(b) ?? "9999";
    return fa.localeCompare(fb);
  });
