import { diasDesde, esAtrasado } from "./antiguedad";

// Lo que dice la línea de la franja (doc 19 §9.74): cuántos, cuánto y
// cuántos pasan de la alerta.
export interface ResumenDeLaFranja {
  cuantos: number;
  monto: number;
  atrasados: number;
}

export const resumenDe = <T>(
  lista: readonly T[],
  montoDe: (x: T) => number,
  fechaDe: (x: T) => string | null | undefined,
  hoy?: string,
): ResumenDeLaFranja => ({
  cuantos: lista.length,
  monto: lista.reduce((s, x) => s + (montoDe(x) || 0), 0),
  atrasados: lista.filter((x) => esAtrasado(diasDesde(fechaDe(x), hoy))).length,
});

export const sumar = (
  a: ResumenDeLaFranja,
  b: ResumenDeLaFranja,
): ResumenDeLaFranja => ({
  cuantos: a.cuantos + b.cuantos,
  monto: a.monto + b.monto,
  atrasados: a.atrasados + b.atrasados,
});
