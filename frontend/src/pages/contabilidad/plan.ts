import type { CuentaDelPlan } from "../../services/contabilidad.service";
import { matchesSearch, normalizeText } from "../../utils/searchMatch";
import type { Celda } from "./libros";

// EL PLAN DE CUENTAS, SIN DIBUJO (doc 29 §3.10): qué filas se ven según lo
// que está abierto o lo que se busca. El código dice quién cuelga de quién:
// 1 → 1.01 → 1.01.01 → 1.01.01.01.

/** De quién cuelga, del más lejano al más cercano. */
export const ramaDe = (codigo: string): string[] => {
  const partes = codigo.split(".");
  return partes.slice(0, -1).map((_, i) => partes.slice(0, i + 1).join("."));
};

/** Sin buscar: los cuatro grupos y lo que cuelga de algo abierto. Buscando:
 *  lo que calza, con todo lo que tiene arriba. */
export const filasDelPlan = (
  cuentas: readonly CuentaDelPlan[],
  abiertas: ReadonlySet<string>,
  busca: string,
): CuentaDelPlan[] => {
  if (!busca.trim())
    return cuentas.filter((c) =>
      ramaDe(c.codigo).every((p) => abiertas.has(p)),
    );
  const calzan = cuentas.filter(
    (c) =>
      c.codigo.startsWith(busca.trim()) ||
      matchesSearch(busca, c.nombre, c.enEventia),
  );
  const visibles = new Set(
    calzan.flatMap((c) => [c.codigo, ...ramaDe(c.codigo)]),
  );
  return cuentas.filter((c) => visibles.has(c.codigo));
};

const CLASIFICACION: Record<string, string> = {
  activo_circulante: "Activo circulante",
  activo_fijo: "Activo fijo",
  activo_otros: "Otros activos",
  pasivo_circulante: "Pasivo circulante",
  patrimonio: "Patrimonio",
  operating_income: "Ingresos de operación",
  sales_cost: "Costo de ventas",
  management_and_sales_cost: "Administración y ventas",
  non_operating_income: "Ingresos no operacionales",
  non_operating_cost: "Egresos no operacionales",
};
/** Dónde va en el Balance Clasificado o en el Estado de Resultados. */
export const nombreDeClasificacion = (c: CuentaDelPlan): string =>
  c.clasificacion ? (CLASIFICACION[c.clasificacion] ?? "") : "";

/** El nombre de Eventia, solo si es otro que el de Clay. */
export const otroNombre = (c: CuentaDelPlan): string =>
  c.enEventia && normalizeText(c.enEventia) !== normalizeText(c.nombre)
    ? c.enEventia
    : "";

export const planEnExcel = (cuentas: readonly CuentaDelPlan[]): Celda[][] => [
  ["Plan de Cuentas"],
  ["Código", "Cuenta", "Nivel", "Clasificación", "Puente", "En Eventia"],
  ...cuentas.map((c) => [
    c.codigo,
    c.nombre,
    c.nivel,
    nombreDeClasificacion(c),
    c.puente ? "Sí" : "",
    c.enEventia ?? "",
  ]),
];
