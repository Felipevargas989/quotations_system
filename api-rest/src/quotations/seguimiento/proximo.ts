import { diasEntre, sumarDias } from '../generar/fechas';
import { ESTADOS_CON_SEGUIMIENTO, fechaEnChile } from './elegibles';

// CUÁNDO TOCA EL PRÓXIMO SEGUIMIENTO (doc 18 §13; Felipe, 27-12-2026): «si el
// evento es en menos de 2 o 3 semanas, 3, 4 o 5 días; si es en 4 o 5 meses más,
// podemos esperar 2 o 3 semanas». La pantalla lleva la misma tabla
// (frontend/src/utils/proximoSeguimiento.ts): se cambian juntas.

/** Hasta cuántos días faltan para el evento, y cuántos se espera. */
const PLAZOS: [faltan: number, espera: number][] = [
  [10, 3],
  [21, 5],
  [60, 7],
  [120, 14],
  [Infinity, 21],
];
/** El primero, tras enviar la cotización, y la llamada nunca esperan más. */
export const PLAZO_DEL_PRIMERO = 7;

type Fecha = Date | string | null | undefined;
/** El día de un evento: medianoche UTC (mapa 01, regla 29). */
const diaDe = (f: Fecha): string | null =>
  f ? (f instanceof Date ? f.toISOString() : String(f)).slice(0, 10) : null;

export const plazo = (evento: Fecha, desde: string): number => {
  const dia = diaDe(evento);
  if (!dia) return PLAZO_DEL_PRIMERO;
  const faltan = diasEntre(desde, dia);
  return PLAZOS.find(([hasta]) => faltan <= hasta)?.[1] ?? PLAZO_DEL_PRIMERO;
};

/** AAAA-MM-DD, o null si ya no alcanza. Aparece en la lista al día siguiente:
 *  por eso, a más tardar dos días antes del evento. */
export const proximaFecha = (
  evento: Fecha,
  desde: string,
  tope = Infinity,
): string | null => {
  const fecha = sumarDias(desde, Math.min(tope, plazo(evento, desde)));
  const dia = diaDe(evento);
  if (!dia) return fecha;
  const ultimo = sumarDias(dia, -2);
  if (ultimo < desde) return null;
  return fecha < ultimo ? fecha : ultimo;
};

/** El de una cotización que acaba de salir; ninguno si ya está vendida. */
export const trasEnviarla = (q: {
  quotation_status: string;
  event_date?: Fecha;
}): string | null =>
  ['solicitada', ...ESTADOS_CON_SEGUIMIENTO].includes(q.quotation_status)
    ? proximaFecha(q.event_date, fechaEnChile(), PLAZO_DEL_PRIMERO)
    : null;

/** Sin próximo contacto anotado, se cuenta desde lo último que se hizo. */
export const elQueFalta = (
  evento: Fecha,
  momentos: (string | null | undefined)[],
): string | null => {
  const ultimo = momentos
    .filter((m): m is string => !!m)
    .map((m) => fechaEnChile(new Date(m)))
    .sort()
    .at(-1);
  return ultimo ? proximaFecha(evento, ultimo, PLAZO_DEL_PRIMERO) : null;
};
