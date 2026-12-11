import type { SituacionEnLaLista } from "../../services/documentosTributarios.service";
import { hoyEnChile } from "../../utils/dates";
import { type Rango, delMes } from "./rangoDeFechas";
import { type PestanaDeOrigen, tiposDeFabricaDe } from "./origenDeLaLista";

// LOS FILTROS DE LA LISTA DE FACTURACIÓN (§9.22). Viven en la página, no
// en la lista: al ir a anular o a emitir y volver, la lista se arma de
// nuevo y antes volvía al mes en curso (Felipe, 08-11, anulando la 377 y
// la 378 de octubre: *"el sistema me borra los filtros de fecha"*).

/** Un tipo de documento del filtro: factura, boleta, NC o ND, y desde el
 *  §9.84 (11-12) la nota de venta, «nv». */
export type TipoDelFiltro = "33" | "39" | "61" | "56" | "nv";
export type EstadoDelFiltro = "todos" | Exclude<SituacionEnLaLista, "nota">;

export interface Filtros {
  q: string;
  /** §9.68 (09-12): los tipos marcados, de a varios. Vacío, todos. */
  tipos: TipoDelFiltro[];
  estado: EstadoDelFiltro;
  desde: string;
  hasta: string;
}

/** De fábrica (Felipe, 09-12): las facturas con sus notas, sin boletas;
 *  §9.84, con las notas de venta. */
export const TIPOS_DE_FABRICA: TipoDelFiltro[] = ["33", "61", "56", "nv"];
const VALIDOS = new Set<string>(["33", "39", "61", "56", "nv"]);

/** §9.68: los tipos marcados se recuerdan por usuario (en este navegador,
 *  como el filtro del Calendario); §9.70, cada pestaña los suyos. «Todo»
 *  usa la llave de antes, así lo ya marcado sigue ahí. */
const llaveDeTipos = (usuario: string, p: PestanaDeOrigen) =>
  p === "todo"
    ? `eventia_facturacion_tipos:${usuario}`
    : `eventia_facturacion_tipos:${p}:${usuario}`;

/** §9.84: la marca de que lo guardado ya recibió «nv». Sin ella, quien
 *  guardó sus tipos antes de las notas de venta no las vería nunca. */
const llaveDeLaVersion = (usuario: string, p: PestanaDeOrigen) =>
  `${llaveDeTipos(usuario, p)}:v`;
const VERSION_CON_NOTAS_DE_VENTA = "nv";

/** §9.84: suma «nv» UNA sola vez a lo guardado antes de las notas de venta.
 *  Después queda la marca: si la desmarca a propósito, se respeta. Vacío ya
 *  es «todos», no se toca. */
const conLasNotasDeVenta = (
  usuario: string,
  p: PestanaDeOrigen,
  tipos: TipoDelFiltro[],
): TipoDelFiltro[] => {
  if (
    localStorage.getItem(llaveDeLaVersion(usuario, p)) ===
    VERSION_CON_NOTAS_DE_VENTA
  )
    return tipos;
  const nuevos =
    tipos.length > 0 && !tipos.includes("nv")
      ? [...tipos, "nv" as const]
      : tipos;
  localStorage.setItem(llaveDeTipos(usuario, p), JSON.stringify(nuevos));
  localStorage.setItem(
    llaveDeLaVersion(usuario, p),
    VERSION_CON_NOTAS_DE_VENTA,
  );
  return nuevos;
};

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
    const tipos = v.filter((t): t is TipoDelFiltro => VALIDOS.has(String(t)));
    return conLasNotasDeVenta(usuario, p, tipos);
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
    localStorage.setItem(
      llaveDeLaVersion(usuario, p),
      VERSION_CON_NOTAS_DE_VENTA,
    );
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
  ...(rango ?? delMes(hoyEnChile())),
});
