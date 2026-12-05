import type { Asignacion } from "../../types/people.types";

// Lo que dice el globo de una casilla de la sábana (ver GloboDeLaCasilla):
// el horario y el monto de cada uno, el total del día y cuántos faltan.

export const clp = (n: number) =>
  "$" + Math.round(n || 0).toLocaleString("es-CL");

const hora = (v: string | null) => (v ? v.slice(0, 5) : null);

/** «09:00–18:00»; con una sola hora, esa; sin ninguna, «sin horario». */
export const horarioDe = (a: Pick<Asignacion, "starts_at" | "ends_at">) => {
  const ini = hora(a.starts_at);
  const fin = hora(a.ends_at);
  if (ini && fin) return `${ini}–${fin}`;
  return ini ?? fin ?? "sin horario";
};

/** El monto de la jornada; la planta no cuesta un peso extra. */
export const montoDe = (a: Pick<Asignacion, "amount" | "kind">) =>
  a.amount != null
    ? clp(a.amount)
    : a.kind === "planta"
      ? "planta"
      : "sin monto";

export interface ResumenDelGlobo {
  readonly total: number;
  /** Freelance sin monto puesto: no suman al total. */
  readonly sinMonto: number;
  readonly faltan: number;
}

export const resumenDelGlobo = (
  gente: readonly Pick<Asignacion, "amount" | "kind">[],
  necesita: number,
): ResumenDelGlobo => ({
  total: gente.reduce((s, a) => s + (a.amount ?? 0), 0),
  sinMonto: gente.filter((a) => a.amount == null && a.kind !== "planta").length,
  faltan: Math.max(0, necesita - gente.length),
});

/** El mismo globo en texto plano, para lectores de pantalla. */
export const textoDelGlobo = (
  gente: readonly Asignacion[],
  necesita: number,
  aviso?: string,
) => {
  const r = resumenDelGlobo(gente, necesita);
  return [
    aviso,
    ...gente.map(
      (a) => `${a.people?.name ?? "—"}: ${horarioDe(a)}, ${montoDe(a)}`,
    ),
    `Total del día ${clp(r.total)}`,
    r.faltan > 0 ? `Faltan ${String(r.faltan)}` : null,
  ]
    .filter(Boolean)
    .join(". ");
};
