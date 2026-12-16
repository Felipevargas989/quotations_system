import type { PersonaConTurnos } from "../../services/turnos.service";

// En qué está cada persona con su link (doc 10 §27). Un estado por persona,
// del que pide más atención al que ya está listo.

export type EstadoDePersona =
  | "no_puede"
  | "sin_link"
  | "sin_enviar"
  | "sin_abrir"
  | "abrio"
  | "confirmo";

export const ESTADOS: Record<
  EstadoDePersona,
  { texto: string; titulo: string; chip: string; tarjeta: string }
> = {
  no_puede: {
    texto: "No puede",
    titulo: "No puede un día",
    chip: "bg-red-100 text-red-800",
    tarjeta: "border-l-red-500 text-red-700",
  },
  sin_link: {
    texto: "Sin link",
    titulo: "Sin link",
    chip: "bg-gray-100 text-gray-700",
    tarjeta: "border-l-gray-400 text-gray-700",
  },
  sin_enviar: {
    texto: "Sin enviar",
    titulo: "Sin enviar",
    chip: "bg-violet-100 text-violet-800",
    tarjeta: "border-l-violet-500 text-violet-700",
  },
  sin_abrir: {
    texto: "Sin abrir",
    titulo: "No ha abierto",
    chip: "bg-sky-100 text-sky-800",
    tarjeta: "border-l-sky-500 text-sky-700",
  },
  abrio: {
    texto: "Abrió",
    titulo: "Abrió, no responde",
    chip: "bg-amber-100 text-amber-800",
    tarjeta: "border-l-amber-500 text-amber-700",
  },
  confirmo: {
    texto: "Confirmó",
    titulo: "Confirmó todo",
    chip: "bg-emerald-100 text-emerald-800",
    tarjeta: "border-l-emerald-500 text-emerald-700",
  },
};

export const ORDEN = Object.keys(ESTADOS) as EstadoDePersona[];

export function estadoDePersona(p: PersonaConTurnos): EstadoDePersona {
  if (p.turnos.some((t) => t.estado === "no")) return "no_puede";
  if (p.turnos.every((t) => t.estado === "si")) return "confirmo";
  if (!p.enlace) return "sin_link";
  if (p.enlace.abierto_en) return "abrio";
  return p.enlace.enviado_en ? "sin_abrir" : "sin_enviar";
}

const dia = (d: string) =>
  new Intl.DateTimeFormat("es-CL", {
    weekday: "short",
    day: "numeric",
    timeZone: "UTC",
  })
    .format(new Date(`${d}T00:00:00Z`))
    .replace(/[.,]/g, "");

/** La línea chica: qué días no puede y cuántos faltan. */
export function detalleDe(p: PersonaConTurnos): string {
  const no = p.turnos.filter((t) => t.estado === "no").map((t) => dia(t.day));
  const faltan = p.turnos.filter((t) => t.estado === "pendiente").length;
  return [
    no.length ? `No puede: ${no.join(", ")}` : "",
    faltan ? (faltan === 1 ? "Falta 1" : `Faltan ${faltan}`) : "",
    p.bloqueada ? "Persona bloqueada" : "",
    !p.tiene_telefono ? "Sin teléfono" : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

/** A quién falta mirar: quien tiene algo por confirmar o avisó que no puede.
 *  Con todo confirmado no se muestra (Felipe, 15-12): ya está en verde. */
export const conAlgoPendiente = (p: PersonaConTurnos) =>
  p.turnos.some((t) => t.estado !== "si");

/** Cuántas personas tienen algo por responder y cuántas avisaron que no. */
export const resumenDeConfirmaciones = (ps: readonly PersonaConTurnos[]) => ({
  porConfirmar: ps.filter((p) => p.turnos.some((t) => t.estado === "pendiente"))
    .length,
  noPueden: ps.filter((p) => p.turnos.some((t) => t.estado === "no")).length,
});

/** Las jornadas en que la persona avisó que no puede: van en rojo. */
export const jornadasQueNoPueden = (
  ps: readonly PersonaConTurnos[],
): ReadonlySet<number> =>
  new Set(
    ps.flatMap((p) =>
      p.turnos.filter((t) => t.estado === "no").map((t) => t.id),
    ),
  );
