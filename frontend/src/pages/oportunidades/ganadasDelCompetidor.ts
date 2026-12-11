import type {
  GanadaDelMercado,
  HastaCuando,
  ResumenDeGanadas,
} from "../../services/competencia.service";
import { formatCurrency } from "../../utils/currencies";
import { formatFechaEvento } from "../../utils/dates";

// LO QUE GANÓ CADA COMPETIDOR, AL DÍA (decisión 164 del doc 17). Felipe,
// 11-12-2026: «necesito que muestre el historial, pueden ser las últimas 30
// o quizá agruparla de alguna forma, pero necesito tener monitoreado a todos
// mis competidores». Elegido: en la lista, la última ganada y cuántas en 90
// días; en la ficha, las últimas 30, agrupables por mes o por comprador.
// Sale del mercado de ChileCompra: licitaciones y compras ágiles juntas.
// Los textos y la agrupación, sin pantalla, para probarlos solos.

export const NOMBRE_DEL_TIPO: Record<GanadaDelMercado["tipo"], string> = {
  licitacion: "Licitación",
  compra_agil: "Compra ágil",
};

const MESES = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
];

const PALABRAS_CHICAS = new Set(["de", "del", "la", "las", "los", "el", "y"]);

/** «ILUSTRE MUNICIPALIDAD DE QUILLON» → «Ilustre Municipalidad de Quillon».
 *  Lo que ya viene con minúsculas queda como está. */
export const comoNombre = (texto: string | null | undefined): string => {
  const t = (texto ?? "").trim();
  if (!t || t !== t.toUpperCase()) return t;
  return t
    .toLowerCase()
    .split(/\s+/)
    .map((p, i) =>
      i > 0 && PALABRAS_CHICAS.has(p)
        ? p
        : p.charAt(0).toUpperCase() + p.slice(1),
    )
    .join(" ");
};

const plata = (n: number | null | undefined) =>
  n != null && n > 0 ? formatCurrency(n, "CLP") : null;

const ganadasEnPalabras = (n: number) =>
  n === 0 ? "ninguna" : `${n} ${n === 1 ? "ganada" : "ganadas"}`;

/** «Última ganada: 28 nov 2026 · Compra ágil · Ilustre Municipalidad de
 *  Quillon · $1.400.000». null si no ganó nada en el mercado. */
export const textoDeLaUltimaGanada = (
  m: ResumenDeGanadas | null | undefined,
): string | null => {
  const u = m?.ultima;
  if (!u) return null;
  return [
    `Última ganada: ${formatFechaEvento(u.fecha, "medio")}`,
    NOMBRE_DEL_TIPO[u.tipo],
    comoNombre(u.organismo) || null,
    plata(u.monto),
  ]
    .filter(Boolean)
    .join(" · ");
};

/** «En 90 días: 16 ganadas ($92.284.620)». */
export const textoDeLos90Dias = (m: ResumenDeGanadas): string => {
  const monto = plata(m.monto_90_dias);
  return `En 90 días: ${ganadasEnPalabras(m.ganadas_90_dias)}${
    monto ? ` (${monto})` : ""
  }`;
};

/** «Ganó 152 en 3 años ($678.648.416)». */
export const textoDeLos3Anios = (m: ResumenDeGanadas): string => {
  const monto = plata(m.monto);
  return `Ganó ${m.ganadas} en 3 años${monto ? ` (${monto})` : ""}`;
};

const nombreDelMes = (mes: string) => {
  const [anio, m] = mes.slice(0, 7).split("-");
  return `${MESES[Number(m) - 1] ?? m} ${anio}`;
};

/** «Licitaciones al 10 dic 2026 · compras ágiles hasta noviembre 2026 (las
 *  de diciembre llegan los primeros días de enero)». */
export const textoDeHastaCuando = (h: HastaCuando | null | undefined) => {
  if (!h || (!h.licitaciones && !h.compras_agiles)) return null;
  const partes: string[] = [];
  if (h.licitaciones) {
    partes.push(
      `Licitaciones al ${formatFechaEvento(h.licitaciones, "medio")}`,
    );
  }
  if (h.compras_agiles) {
    const mes = Number(h.compras_agiles.slice(5, 7));
    const siguiente = mes === 12 ? 1 : mes + 1;
    const despues = siguiente === 12 ? 1 : siguiente + 1;
    partes.push(
      `compras ágiles hasta ${nombreDelMes(h.compras_agiles)} (las de ${
        MESES[siguiente - 1]
      } llegan los primeros días de ${MESES[despues - 1]})`,
    );
  }
  const texto = partes.join(" · ");
  return texto.charAt(0).toUpperCase() + texto.slice(1);
};

export type GrupoDeGanadas = {
  clave: string;
  titulo: string;
  ganadas: GanadaDelMercado[];
  monto: number;
};

const sumar = (g: readonly GanadaDelMercado[]) =>
  g.reduce((s, x) => s + (x.monto ?? 0), 0);

/** Por mes, del más nuevo al más viejo; dentro, de la más nueva. */
export const porMes = (
  ganadas: readonly GanadaDelMercado[],
): GrupoDeGanadas[] => {
  const grupos = new Map<string, GanadaDelMercado[]>();
  for (const g of ganadas) {
    const clave = g.fecha?.slice(0, 7) ?? "sin fecha";
    grupos.set(clave, [...(grupos.get(clave) ?? []), g]);
  }
  return [...grupos]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([clave, lista]) => ({
      clave,
      titulo: clave === "sin fecha" ? "Sin fecha" : nombreDelMes(clave),
      ganadas: lista,
      monto: sumar(lista),
    }));
};

/** Por comprador: el que más le compra primero (por veces y luego monto).
 *  Se agrupa por el código del organismo: el nombre viene escrito distinto
 *  según el archivo («ILUSTRE MUNICIPALIDAD…», «Ilustre Municipalidad…»). */
export const porComprador = (
  ganadas: readonly GanadaDelMercado[],
): GrupoDeGanadas[] => {
  const grupos = new Map<string, GanadaDelMercado[]>();
  for (const g of ganadas) {
    const clave =
      g.organismo_codigo ||
      comoNombre(g.organismo).toLowerCase() ||
      "sin comprador";
    grupos.set(clave, [...(grupos.get(clave) ?? []), g]);
  }
  return [...grupos]
    .map(([clave, lista]) => ({
      clave,
      titulo:
        comoNombre(lista.find((g) => g.organismo)?.organismo) ||
        "Sin comprador",
      ganadas: lista,
      monto: sumar(lista),
    }))
    .sort(
      (a, b) =>
        b.ganadas.length - a.ganadas.length ||
        b.monto - a.monto ||
        a.titulo.localeCompare(b.titulo),
    );
};
