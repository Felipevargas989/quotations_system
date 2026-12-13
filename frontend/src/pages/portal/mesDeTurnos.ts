import type { MisTurnos } from "../../services/turnos.service";

// El calendario del link del trabajador (doc 10 §27.1): qué color lleva cada
// día y cómo se arma el mes, de lunes a domingo.

export type EstadoDelDia = "confirmado" | "pendiente" | "trabajado" | "no";

/** Con dos turnos el mismo día manda el que pide algo: lo que falta
 *  responder, después el «no puedo», después lo confirmado. */
export function estadoPorDia(
  d: Pick<MisTurnos, "trabajados" | "turnos">,
): ReadonlyMap<string, EstadoDelDia> {
  const dias = new Map<string, EstadoDelDia>(
    d.trabajados.map((dia) => [dia, "trabajado"]),
  );
  const peso = { confirmado: 1, no: 2, pendiente: 3, trabajado: 0 };
  for (const t of d.turnos) {
    const e =
      t.estado === "si" ? "confirmado" : t.estado === "no" ? "no" : "pendiente";
    const antes = dias.get(t.dia);
    if (!antes || peso[e] > peso[antes]) dias.set(t.dia, e);
  }
  return dias;
}

/** Las casillas de un mes («2026-12»): nulls hasta el día en que empieza. */
export function casillasDelMes(mes: string): (string | null)[] {
  const [a, m] = mes.split("-").map(Number);
  const lunes0 = (new Date(Date.UTC(a, m - 1, 1)).getUTCDay() + 6) % 7;
  const dias = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return [
    ...Array.from({ length: lunes0 }, () => null),
    ...Array.from(
      { length: dias },
      (_, i) => `${mes}-${String(i + 1).padStart(2, "0")}`,
    ),
  ];
}

export function mesVecino(mes: string, n: 1 | -1): string {
  const [a, m] = mes.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1 + n, 1)).toISOString().slice(0, 7);
}

/** Hasta dónde se puede mover: del primer al último mes con algo, con el de
 *  hoy siempre adentro. */
export function rangoDeMeses(dias: Iterable<string>, hoy: string) {
  const meses = [hoy, ...dias].map((d) => d.slice(0, 7)).sort();
  return { primero: meses[0], ultimo: meses[meses.length - 1] };
}
