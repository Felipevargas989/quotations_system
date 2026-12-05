// Las tareas y las notas del Plan del día como lista (doc 10 §21,
// 05-12-2026). En la base, un texto con una tarea por línea; en pantalla,
// la pieza de notas de la ficha de cocina (components/ListaDeNotas).
import type { Nota } from "../../components/ListaDeNotas";

/** Ancho fijo del texto de cada tarea AM/PM, en px, igual en pantalla y en
 *  la hoja impresa (la columna de tarea mide 48 mm en la hoja carta). */
export const ANCHO_TAREA = 150;
/** Cada tarea ocupa como máximo 2 líneas a ese ancho (regla de Felipe). */
export const LINEAS_POR_TAREA = 2;
/** Tope de caracteres por tarea. Medido el 05-12-2026 con letra de 12 px
 *  en Chrome, a 150 px: caben 25 por línea en texto normal y 49 en dos
 *  líneas cortando por palabras. En MAYÚSCULAS caben menos (22 por línea):
 *  ahí la casilla corta antes, al llegar a la tercera línea. */
export const TOPE_TAREA = 48;
/** Tope de cada nota del día, que va a todo el ancho de la hoja. */
export const TOPE_NOTA_DEL_DIA = 200;

export const aLineas = (v: string | null | undefined) =>
  (v ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

/** Las líneas guardadas como notas de la lista (la clave es la posición). */
export const aNotas = (v: string | null | undefined): Nota[] =>
  aLineas(v).map((texto, i) => ({ id: i, texto }));

/** El texto con una nota más al final. */
export const conNota = (v: string | null | undefined, nota: string) =>
  [...aLineas(v), nota.trim()].filter(Boolean).join("\n") || null;

/** El texto sin la nota de esa posición; vacío = null (se borra la fila). */
export const sinNota = (v: string | null | undefined, posicion: number) =>
  aLineas(v)
    .filter((_, i) => i !== posicion)
    .join("\n") || null;
