// EL NOMBRE DEL EVENTO EN LA SÁBANA: SIN FECHA Y CON PERSONAS (Felipe,
// 04-12-2026: «sí, quita la fecha y suma las personas»). La barra de
// color ya marca los días; lo que faltaba a la vista era cuántos vienen.
// «#771 · Fundación… · 120 pers.», y con niños «443 pers. (120 niños)».
// La fecha sigue en el globo al pasar el mouse por el nombre.
//
// `personas` es el total de la cotización (people_count), niños
// incluidos; los niños van entre paréntesis, como en el resumen del día.

export interface EventoDeLaBanda {
  readonly numero: number;
  readonly cliente: string;
  readonly personas: number;
  readonly ninos: number;
  readonly inicio: string | null;
  readonly termino: string | null;
}

const fechaCorta = (isoDia: string) => {
  const d = new Date(`${isoDia}T12:00:00Z`);
  const dia = d
    .toLocaleDateString("es-CL", { weekday: "short", timeZone: "UTC" })
    .replace(".", "");
  const mes = d
    .toLocaleDateString("es-CL", { month: "short", timeZone: "UTC" })
    .replace(".", "");
  return `${dia} ${String(d.getUTCDate())} ${mes}`;
};

/** «120 pers.» o «443 pers. (120 niños)»; sin personas, nada. */
export const personasDelEvento = (
  e: Pick<EventoDeLaBanda, "personas" | "ninos">,
) => {
  if (!(e.personas > 0)) return "";
  const ninos = e.ninos > 0 ? ` (${String(e.ninos)} niños)` : "";
  return `${String(e.personas)} pers.${ninos}`;
};

/** Lo que sigue al número en la banda: «Cliente · 120 pers.». */
export const detalleDeLaBanda = (e: EventoDeLaBanda) =>
  [e.cliente, personasDelEvento(e)].filter(Boolean).join(" · ");

/** La fecha del evento, para el globo: «mar 1 dic» o «mié 4 nov al dom
 *  8 nov». Sin fecha, nada. */
export const fechasDelEvento = (
  e: Pick<EventoDeLaBanda, "inicio" | "termino">,
) => {
  if (!e.inicio) return "";
  return e.termino && e.termino !== e.inicio
    ? `${fechaCorta(e.inicio)} al ${fechaCorta(e.termino)}`
    : fechaCorta(e.inicio);
};
