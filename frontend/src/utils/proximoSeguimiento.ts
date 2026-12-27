import { DateTime } from "luxon";
import { ZONA_CHILE } from "./dates";

// CUÁNDO TOCA EL PRÓXIMO SEGUIMIENTO de una enviada que no lo tiene anotado
// (doc 18 §13). La misma tabla del motor
// (api-rest/src/quotations/seguimiento/proximo.ts): se cambian juntas.

/** Hasta cuántos días faltan para el evento, y cuántos se espera. */
const PLAZOS = [
  [10, 3],
  [21, 5],
] as const;
const PLAZO_DEL_PRIMERO = 7;

/** AAAA-MM-DD desde lo último que se hizo, o null si el evento ya no da. */
export const proximoSeguimiento = (
  evento: string | null | undefined,
  momentos: (string | null | undefined)[],
): string | null => {
  const ultimo = momentos
    .filter((m): m is string => !!m)
    .map((m) => DateTime.fromISO(m, { zone: ZONA_CHILE }).toISODate() ?? "")
    .sort()
    .pop();
  if (!ultimo) return null;
  const desde = DateTime.fromISO(ultimo, { zone: "utc" });
  if (!evento) return desde.plus({ days: PLAZO_DEL_PRIMERO }).toISODate();
  const dia = DateTime.fromISO(evento.slice(0, 10), { zone: "utc" });
  const faltan = dia.diff(desde, "days").days;
  const tope = dia.minus({ days: 2 });
  if (tope < desde) return null;
  const plazo =
    PLAZOS.find(([hasta]) => faltan <= hasta)?.[1] ?? PLAZO_DEL_PRIMERO;
  return DateTime.min(desde.plus({ days: plazo }), tope).toISODate();
};
