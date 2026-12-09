import type { SituacionEnLaLista } from "../../services/documentosTributarios.service";
import { hoyEnChile } from "../../utils/dates";
import type { Atajo, Rango } from "./rangoDeFechas";
import { type PestanaDeOrigen, tiposDeFabricaDe } from "./origenDeLaLista";

// LOS FILTROS DE LA LISTA DE FACTURACIÓN (§9.22). Viven en la página, no
// en la lista: al ir a anular o a emitir y volver, la lista se arma de
// nuevo y antes volvía al mes en curso (Felipe, 08-11, anulando la 377 y
// la 378 de octubre: *"el sistema me borra los filtros de fecha"*).

/** El mes de una fecha: del primero al último día (AAAA-MM-DD). */
const delMes = (hoy: string) => {
  const [a, m] = hoy.split("-").map(Number);
  const ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate();
  const mes = hoy.slice(0, 7);
  return {
    desde: `${mes}-01`,
    hasta: `${mes}-${String(ultimo).padStart(2, "0")}`,
  };
};

/** Un tipo de documento del filtro: factura, boleta, NC o ND. */
export type TipoDelFiltro = "33" | "39" | "61" | "56";
export type EstadoDelFiltro = "todos" | Exclude<SituacionEnLaLista, "nota">;

export interface Filtros {
  q: string;
  /** §9.68 (09-12): los tipos marcados, de a varios. Vacío, todos. */
  tipos: TipoDelFiltro[];
  estado: EstadoDelFiltro;
  /** §9.69 (09-12): el atajo de las fechas; al escribir una, «elegir». */
  atajo: Atajo;
  desde: string;
  hasta: string;
}

/** De fábrica (Felipe, 09-12): las facturas con sus notas, sin boletas. */
export const TIPOS_DE_FABRICA: TipoDelFiltro[] = ["33", "61", "56"];
const VALIDOS = new Set<string>(["33", "39", "61", "56"]);

/** §9.68: los tipos marcados se recuerdan por usuario (en este navegador,
 *  como el filtro del Calendario); §9.70, cada pestaña los suyos. «Todo»
 *  usa la llave de antes, así lo ya marcado sigue ahí. */
const llaveDeTipos = (usuario: string, p: PestanaDeOrigen) =>
  p === "todo"
    ? `eventia_facturacion_tipos:${usuario}`
    : `eventia_facturacion_tipos:${p}:${usuario}`;

export const tiposGuardados = (
  usuario?: string | null,
  p: PestanaDeOrigen = "todo",
): TipoDelFiltro[] => {
  const deFabrica = tiposDeFabricaDe(p);
  if (!usuario) return deFabrica;
  try {
    const crudo = localStorage.getItem(llaveDeTipos(usuario, p));
    if (crudo == null) return deFabrica;
    const v: unknown = JSON.parse(crudo);
    if (!Array.isArray(v)) return deFabrica;
    return v.filter((t): t is TipoDelFiltro => VALIDOS.has(String(t)));
  } catch {
    return deFabrica;
  }
};

export const guardarTipos = (
  usuario: string | null | undefined,
  tipos: TipoDelFiltro[],
  p: PestanaDeOrigen = "todo",
) => {
  if (!usuario) return;
  try {
    localStorage.setItem(llaveDeTipos(usuario, p), JSON.stringify(tipos));
  } catch {
    /* sin almacenamiento: se usa lo de fábrica la próxima vez */
  }
};

/** Lo de fábrica: del mes en curso, con los tipos y el rango que se le
 *  dan (los guardados del usuario, §9.68 y §9.69). */
export const filtrosDeHoy = (
  tipos: TipoDelFiltro[] = TIPOS_DE_FABRICA,
  rango?: Rango,
): Filtros => ({
  q: "",
  tipos: [...tipos],
  estado: "todos",
  ...(rango ?? { atajo: "mes" as const, ...delMes(hoyEnChile()) }),
});
