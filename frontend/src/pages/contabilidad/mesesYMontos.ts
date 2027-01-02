import type { LineaDelDetalle } from "../../services/contabilidad.service";

// Los cálculos de la pantalla de Contabilidad y caja, sin dibujo.

const MESES = [
  "Ene",
  "Feb",
  "Mar",
  "Abr",
  "May",
  "Jun",
  "Jul",
  "Ago",
  "Sep",
  "Oct",
  "Nov",
  "Dic",
];

/** «2026-12» → «Dic 26». */
export const rotuloDeMes = (mes: string): string => {
  const [a, m] = mes.split("-");
  return `${MESES[Number(m) - 1]} ${a.slice(2)}`;
};

/** «por cerrar»: ya pasó y todavía suma ventas por facturar (doc 29 §3.8). */
export type EstadoDelMes = "real" | "por cerrar" | "en curso" | "forecast";
export const estadoDelMes = (
  mes: string,
  enCurso: string | null,
  porCerrar: readonly string[] = [],
): EstadoDelMes => {
  if (porCerrar.includes(mes)) return "por cerrar";
  if (!enCurso || mes < enCurso) return "real";
  return mes === enCurso ? "en curso" : "forecast";
};

export const miles = (n: number): string =>
  n === 0 ? "–" : Math.round(n).toLocaleString("es-CL");

export const enMillones = (n: number): string =>
  `${n <= -50_000 ? "-" : ""}$${(Math.abs(n) / 1e6).toLocaleString("es-CL", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })} M`;

export const suma = (v: readonly number[]): number =>
  v.reduce((s, x) => s + x, 0);

const CUANTOS_NOMBRES = 25;
/** Lo que no se pudo asignar va al final, pese lo que pese. */
const AL_FINAL = ["Sin cargo", "Por asignar", "Sin cabaña", "Sin número"];
const alFinal = (nombre: string) => AL_FINAL.indexOf(nombre);

/** El detalle por nombre, los más grandes primero y el resto en «Otros». Con
 *  `acumulado` (el balance) cada mes muestra lo que quedaba a su cierre. */
export function porNombre(
  lineas: readonly LineaDelDetalle[],
  meses: readonly string[],
  opciones: { acumulado?: boolean; signo?: 1 | -1 } = {},
): { nombre: string; valores: number[] }[] {
  const { acumulado = false, signo = 1 } = opciones;
  const lugar = new Map(meses.map((m, i) => [m, i]));
  const nombres = new Map<string, number[]>();
  for (const l of lineas) {
    const i = lugar.get(l.mes);
    if (i === undefined) continue;
    const v = nombres.get(l.nombre) ?? meses.map(() => 0);
    v[i] += Number(l.monto) * signo;
    nombres.set(l.nombre, v);
  }
  const filas = [...nombres].map(([nombre, v]) => {
    let s = 0;
    return { nombre, valores: acumulado ? v.map((x) => (s += x)) : v };
  });
  const peso = (v: number[]) =>
    acumulado
      ? Math.abs(v[v.length - 1] ?? 0)
      : v.reduce((s, x) => s + Math.abs(x), 0);
  filas.sort(
    (a, b) =>
      alFinal(a.nombre) - alFinal(b.nombre) ||
      peso(b.valores) - peso(a.valores),
  );
  if (filas.length <= CUANTOS_NOMBRES) return filas;
  const resto = filas.slice(CUANTOS_NOMBRES);
  return [
    ...filas.slice(0, CUANTOS_NOMBRES),
    {
      nombre: `Otros ${resto.length}`,
      valores: meses.map((_, i) => suma(resto.map((f) => f.valores[i]))),
    },
  ];
}

/** El hospedaje: cada tipo de cabaña con las suyas adentro, por su número. */
export function porGrupo(
  lineas: readonly LineaDelDetalle[],
  meses: readonly string[],
): {
  nombre: string;
  valores: number[];
  filas: ReturnType<typeof porNombre>;
}[] {
  const grupos = [...new Set(lineas.map((l) => l.dentro ?? l.nombre))];
  const enOrden = (a: { nombre: string }, b: { nombre: string }) =>
    alFinal(a.nombre) - alFinal(b.nombre) ||
    a.nombre.localeCompare(b.nombre, "es", { numeric: true });
  return grupos
    .map((nombre) => {
      const suyas = lineas.filter((l) => (l.dentro ?? l.nombre) === nombre);
      const filas = porNombre(suyas, meses);
      return {
        nombre,
        valores: meses.map((_, i) => suma(filas.map((f) => f.valores[i]))),
        filas: suyas.some((l) => l.dentro) ? filas.sort(enOrden) : [],
      };
    })
    .sort(enOrden);
}
