import type { Nota } from "../../components/ListaDeNotas";
// Las tareas del Plan del día en líneas con su punto (doc 10 §21,
// 05-12-2026). Lo puro, aparte de la casilla para probarlo.

/** Caracteres por línea en las casillas Tarea AM y Tarea PM, el mismo en
 *  pantalla y en la hoja. Medido el 05-12-2026 con letra de 12 px (9 pt):
 *  manda el papel, donde cada columna de tarea mide 48 mm (≈160 px para
 *  el texto, después del punto). 22 caben hasta en MAYÚSCULAS (≈7,1 px por
 *  letra); en la pantalla la columna tiene 213 px y sobra. */
export const TOPE_TAREA = 22;
/** En «Tareas generales del día», que van a todo el ancho de la hoja. */
export const TOPE_GENERALES = 90;

export const BALA = "• ";

export const aLineas = (v: string) => v.split("\n");
export const aPantalla = (v: string) =>
  aLineas(v)
    .map((l) => BALA + l)
    .join("\n");
export const desdePantalla = (t: string) =>
  t
    .split("\n")
    .map((l) => l.replace(/^•\s?/, ""))
    .join("\n");

/** Parte una línea larga en líneas de hasta `tope`, por palabras. */
export function partirLinea(linea: string, tope: number): string[] {
  const salida: string[] = [];
  let actual = "";
  for (const palabra of linea.split(/\s+/).filter(Boolean)) {
    let p = palabra;
    while (p.length > tope) {
      if (actual) salida.push(actual);
      salida.push(p.slice(0, tope));
      p = p.slice(tope);
      actual = "";
    }
    if (!actual) actual = p;
    else if (actual.length + 1 + p.length <= tope) actual += ` ${p}`;
    else {
      salida.push(actual);
      actual = p;
    }
  }
  salida.push(actual);
  return salida;
}

/** Lo que se guarda: cada línea sin espacios de más y sin líneas vacías. */
export const tareasLimpias = (v: string) =>
  aLineas(v)
    .map((l) => l.trim())
    .filter(Boolean)
    .join("\n") || null;

// LAS NOTAS DEL DÍA (05-12-2026): la pieza de notas de la ficha de cocina
// (components/ListaDeNotas). En la base, una nota por línea.

/** Tope de cada nota del día, que va a todo el ancho de la hoja. */
export const TOPE_NOTA_DEL_DIA = 200;

const notasGuardadas = (v: string | null | undefined) =>
  aLineas(v ?? "")
    .map((l) => l.trim())
    .filter(Boolean);

/** Las líneas guardadas como notas de la lista (la clave es la posición). */
export const aNotas = (v: string | null | undefined): Nota[] =>
  notasGuardadas(v).map((texto, i) => ({ id: i, texto }));

/** El texto con una nota más al final. */
export const conNota = (v: string | null | undefined, nota: string) =>
  [...notasGuardadas(v), nota.trim()].filter(Boolean).join("\n") || null;

/** El texto sin la nota de esa posición; vacío = null (se borra la fila). */
export const sinNota = (v: string | null | undefined, posicion: number) =>
  notasGuardadas(v)
    .filter((_, i) => i !== posicion)
    .join("\n") || null;
