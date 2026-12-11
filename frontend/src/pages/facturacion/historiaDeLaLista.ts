import type { DocumentoDeLaLista } from "../../services/documentosTributarios.service";
import type { Filtros, TipoDelFiltro } from "./filtrosDeLaLista";

/**
 * EL TIPO DE A VARIOS Y LA HISTORIA DE CADA DOCUMENTO (doc 19 §9.68,
 * 09-12; Felipe con la 481 de Santo Tomás). Salió de `ListaDeDocumentos`
 * para que no pase las 800 líneas.
 */

/** El tipo, de a varios, cada uno con su color. */
export const TIPOS: {
  value: TipoDelFiltro;
  label: string;
  dotClass: string;
}[] = [
  { value: "33", label: "Facturas", dotClass: "bg-blue-600" },
  { value: "39", label: "Boletas", dotClass: "bg-teal-600" },
  { value: "61", label: "Notas de crédito", dotClass: "bg-red-600" },
  { value: "56", label: "Notas de débito", dotClass: "bg-amber-600" },
  // §9.84 (11-12): lo marcado «No emitir», sin folio ni SII.
  { value: "nv", label: "Notas de venta", dotClass: "bg-indigo-500" },
];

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

/** El chip de lo que quedó fuera de las fechas: su mes («octubre», o
 *  «octubre 2025» si es de otro año que el período); si su mes es uno de
 *  los del período (las fechas cortaban el mes), su día, «04-11». */
export const mesDe = (fecha: string | null, desde: string, hasta = desde) => {
  if (!fecha) return null;
  const delMes = fecha.slice(0, 7);
  if (delMes >= desde.slice(0, 7) && delMes <= hasta.slice(0, 7))
    return `${fecha.slice(8, 10)}-${fecha.slice(5, 7)}`;
  const mes = MESES[Number(fecha.slice(5, 7)) - 1];
  return fecha.slice(0, 4) === desde.slice(0, 4)
    ? mes
    : `${mes} ${fecha.slice(0, 4)}`;
};

/** ¿Es de un tipo marcado? (nada marcado, todos) */
export const delTipo = (d: DocumentoDeLaLista, f: Filtros) =>
  !f.tipos.length || f.tipos.includes(String(d.tipo) as TipoDelFiltro);

/** Lo de otro mes que va en la lista: el motor manda aparte (`parientes`)
 *  la factura de otro mes de una nota del período y la nota de otro mes de
 *  una factura del período. Va lo que está en la cadena de algo que se ve,
 *  de los tipos marcados; los ids, para el chip de su mes y para dejarlo
 *  fuera del resumen y del reporte. */
export const deOtroMesEnLaLista = (
  visibles: readonly DocumentoDeLaLista[],
  docs: readonly DocumentoDeLaLista[],
  parientes: readonly DocumentoDeLaLista[],
  f: Filtros,
): Set<number> => {
  const todos = new Map([...docs, ...parientes].map((d) => [d.id, d]));
  const notasDe = new Map<number, number[]>();
  for (const d of todos.values())
    if (d.modifica_id != null)
      notasDe.set(d.modifica_id, [...(notasDe.get(d.modifica_id) ?? []), d.id]);
  const enElPeriodo = new Set(docs.map((d) => d.id));
  const afuera = new Set<number>();
  const pendientes = visibles.map((d) => d.id);
  const vistos = new Set(pendientes);
  while (pendientes.length) {
    const id = pendientes.pop() as number;
    const arriba = todos.get(id)?.modifica_id;
    for (const otro of [
      ...(arriba != null ? [arriba] : []),
      ...(notasDe.get(id) ?? []),
    ]) {
      const doc = todos.get(otro);
      if (!doc || vistos.has(otro) || enElPeriodo.has(otro)) continue;
      vistos.add(otro);
      if (!delTipo(doc, f)) continue;
      afuera.add(otro);
      pendientes.push(otro);
    }
  }
  return afuera;
};
