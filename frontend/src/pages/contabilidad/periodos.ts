import {
  estadoDelMes,
  rotuloDeMes,
  suma,
  type EstadoDelMes,
} from "./mesesYMontos";

// QUÉ PERÍODO SE MIRA Y CÓMO SE JUNTA (doc 29 §3.3). El período es una cosa y
// el forecast otra: lo que viene se reconoce por su color, no por un filtro.
// Un período puede salirse de lo que hay (el año 2027 con datos hasta mayo):
// se muestra lo que hay, y las flechas siguen saltando de a un año.

export type Periodo = { readonly desde: string; readonly hasta: string };
export type VerPor = "mes" | "trimestre" | "anio";

/** Una columna: uno o más meses, por su lugar en la lista del panel. */
export type Columna = {
  readonly indices: readonly number[];
  readonly nombre: string;
  readonly estado: EstadoDelMes;
};
/** Lo que se suma, o el saldo que había al abrir o al cerrar. */
export type Medida = "suma" | "abre" | "cierra";

const numero = (mes: string) => {
  const [a, m] = mes.split("-").map(Number);
  return a * 12 + m - 1;
};
export const sumarMeses = (mes: string, n: number): string => {
  const total = numero(mes) + n;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
};
const largo = (p: Periodo) => numero(p.hasta) - numero(p.desde) + 1;
const igual = (a: Periodo, b: Periodo) =>
  a.desde === b.desde && a.hasta === b.hasta;

const delAnio = (mes: string): Periodo => ({
  desde: `${mes.slice(0, 4)}-01`,
  hasta: `${mes.slice(0, 4)}-12`,
});
const delTrimestre = (mes: string): Periodo => {
  const desde = sumarMeses(mes, -(numero(mes) % 3));
  return { desde, hasta: sumarMeses(desde, 2) };
};

/** Lo que se acaba de vivir y lo que viene: con esto se abre. */
export const alrededorDe = (hoy: string): Periodo => ({
  desde: sumarMeses(hoy, -6),
  hasta: sumarMeses(hoy, 5),
});

export const periodosDeSiempre = (
  hoy: string,
): (Periodo & { readonly nombre: string })[] => [
  { nombre: "Este mes", desde: hoy, hasta: hoy },
  { nombre: "Este trimestre", ...delTrimestre(hoy) },
  { nombre: "Este año", ...delAnio(hoy) },
  { nombre: "Próximos 6 meses", desde: hoy, hasta: sumarMeses(hoy, 5) },
  { nombre: "6 atrás y 5 adelante", ...alrededorDe(hoy) },
];

export const lugaresDe = (meses: readonly string[], p: Periodo): number[] =>
  meses.flatMap((m, i) => (m >= p.desde && m <= p.hasta ? [i] : []));

/** El período anterior (-1) o el siguiente (1), del mismo largo; nulo si ahí
 *  no hay ningún mes. */
export const correr = (
  meses: readonly string[],
  p: Periodo,
  paso: 1 | -1,
): Periodo | null => {
  const n = largo(p) * paso;
  const otro = {
    desde: sumarMeses(p.desde, n),
    hasta: sumarMeses(p.hasta, n),
  };
  return lugaresDe(meses, otro).length ? otro : null;
};

/** «Dic 26», «Ene a dic 26» o «Jun 26 a may 27». */
export const rotuloDeRango = (desde: string, hasta: string): string => {
  if (desde === hasta) return rotuloDeMes(desde);
  const mismoAnio = desde.slice(0, 4) === hasta.slice(0, 4);
  const parte = mismoAnio ? rotuloDeMes(desde).slice(0, 3) : rotuloDeMes(desde);
  return `${parte} a ${rotuloDeMes(hasta).toLowerCase()}`;
};

const rotuloDeTrimestre = (mes: string) =>
  `T${Math.floor((numero(mes) % 12) / 3) + 1} ${mes.slice(2, 4)}`;

export const nombreDelPeriodo = (p: Periodo, hoy: string): string => {
  const conocido = periodosDeSiempre(hoy).find((x) => igual(x, p));
  if (conocido) return conocido.nombre;
  if (igual(p, delAnio(p.desde))) return `Año ${p.desde.slice(0, 4)}`;
  if (igual(p, delTrimestre(p.desde)))
    return `Trimestre ${rotuloDeTrimestre(p.desde).slice(1, 2)}`;
  if (largo(p) > 1) return `${largo(p)} meses`;
  if (p.desde === sumarMeses(hoy, -1)) return "Mes pasado";
  return p.desde === sumarMeses(hoy, 1) ? "Próximo mes" : "Mes elegido";
};

/** Todo pasado, con algo por cerrar, sigue por cerrar. */
const juntos = (suyos: readonly EstadoDelMes[]): EstadoDelMes => {
  if (suyos.every((e) => e === suyos[0])) return suyos[0];
  return suyos.some((e) => e === "en curso" || e === "forecast")
    ? "en curso"
    : "por cerrar";
};

/** Junta los meses elegidos en columnas. Un trimestre o un año a medias dice
 *  qué meses trae: nunca pasa por completo. */
export const armarColumnas = (
  indices: readonly number[],
  meses: readonly string[],
  mesEnCurso: string | null,
  verPor: VerPor,
  porCerrar: readonly string[] = [],
): Columna[] => {
  const grupos = new Map<string, number[]>();
  for (const i of indices) {
    const m = meses[i];
    const clave =
      verPor === "mes"
        ? m
        : (verPor === "trimestre" ? delTrimestre(m) : delAnio(m)).desde;
    grupos.set(clave, [...(grupos.get(clave) ?? []), i]);
  }
  return [...grupos.values()].map((lugares) => {
    const desde = meses[lugares[0]];
    const hasta = meses[lugares[lugares.length - 1]];
    const suyos = lugares.map((i) =>
      estadoDelMes(meses[i], mesEnCurso, porCerrar),
    );
    let nombre = rotuloDeRango(desde, hasta);
    if (verPor === "trimestre" && lugares.length === 3)
      nombre = rotuloDeTrimestre(desde);
    if (verPor === "anio" && lugares.length === 12) nombre = desde.slice(0, 4);
    return {
      indices: lugares,
      nombre,
      estado: juntos(suyos),
    };
  });
};

export const valorDe = (
  valores: readonly number[],
  indices: readonly number[],
  medida: Medida,
): number => {
  if (medida === "abre") return valores[indices[0]] ?? 0;
  if (medida === "cierra") return valores[indices[indices.length - 1]] ?? 0;
  return suma(indices.map((i) => valores[i] ?? 0));
};
