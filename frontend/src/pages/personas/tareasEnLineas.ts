import type { Nota } from "../../components/ListaDeNotas";
// Las tareas del Plan del día en líneas con su punto (doc 10 §21,
// 05-12-2026). Lo puro, aparte de la casilla para probarlo.

/** Caracteres por línea en las casillas Tarea AM y Tarea PM, el mismo en
 *  pantalla y en la hoja. Medido el 05-12-2026 con letra de 12 px (9 pt):
 *  manda el papel, donde cada columna de tarea mide 48 mm (≈160 px para
 *  el texto, después del punto). 22 caben hasta en MAYÚSCULAS (≈7,1 px por
 *  letra); en la pantalla la columna tiene 213 px y sobra. */
export const TOPE_TAREA = 22;
export const BALA = "• ";

export const aLineas = (v: string) => v.split("\n");

// HASTA 2 LÍNEAS POR TAREA (Felipe, 05-12-2026: «recuerda que el máximo de
// texto son 2 líneas de 22 caracteres»). Cada tarea ocupa hasta 2 líneas
// de 22 (44 en total). La segunda sigue la misma tarea: sin «•» nuevo y
// con sangría bajo el texto. El corte va por palabras, igual en pantalla
// y en la hoja. En la base sigue una tarea por línea.

export const LINEAS_POR_TAREA = 2;
/** El largo máximo de una tarea: 2 líneas de 22. */
export const LARGO_TAREA = TOPE_TAREA * LINEAS_POR_TAREA;
/** Sangría de la 2.ª línea cuando el corte se comió un espacio. Mide lo
 *  mismo que «• » (9,4 px contra 9,0 px a 12 px, medido en Chrome). */
export const SANGRIA = "\u2002 ";
/** Sangría cuando una palabra larga se partió a la mitad (no se comió
 *  nada). Se ve igual; distinta solo para leerla de vuelta. */
export const SANGRIA_DURA = "\u2002\u00a0";

export interface Tramo {
  /** Lo que se ve en esa línea. */
  readonly texto: string;
  /** Dónde empieza dentro de la tarea. */
  readonly desde: number;
  /** Viene de una palabra partida a la mitad (no de un espacio). */
  readonly dura: boolean;
}

/** Parte una tarea en líneas de hasta `tope`, por palabras, sin perder ni
 *  agregar nada: el espacio del corte se come y se recupera al leer. */
export function envolver(t: string, tope = TOPE_TAREA): Tramo[] {
  const tramos: Tramo[] = [];
  let desde = 0;
  let dura = false;
  while (t.length - desde > tope) {
    const j = t.lastIndexOf(" ", desde + tope);
    if (j > desde) {
      tramos.push({ texto: t.slice(desde, j), desde, dura });
      desde = j + 1;
      dura = false;
    } else {
      tramos.push({ texto: t.slice(desde, desde + tope), desde, dura });
      desde += tope;
      dura = true;
    }
  }
  tramos.push({ texto: t.slice(desde), desde, dura });
  return tramos;
}

/** La tarea cabe: hasta 44 caracteres y hasta 2 líneas. */
export const cabe = (t: string, tope = TOPE_TAREA) =>
  t.length <= tope * LINEAS_POR_TAREA &&
  envolver(t, tope).length <= LINEAS_POR_TAREA;

const lineasDeTarea = (t: string, tope: number) =>
  envolver(t, tope).map(
    (s, k) => (k === 0 ? BALA : s.dura ? SANGRIA_DURA : SANGRIA) + s.texto,
  );

/** Lo que muestra la casilla: cada tarea con su «•» y su 2.ª línea. */
export const aPantalla = (tareas: readonly string[], tope = TOPE_TAREA) =>
  tareas.flatMap((t) => lineasDeTarea(t, tope)).join("\n");

/** Dónde queda en la casilla el carácter `off` de la tarea `i`. */
export function posEnPantalla(
  tareas: readonly string[],
  i: number,
  off: number,
  tope = TOPE_TAREA,
): number {
  let pos = 0;
  for (let k = 0; k < i; k++)
    for (const l of lineasDeTarea(tareas[k], tope)) pos += l.length + 1;
  const tramos = envolver(tareas[i] ?? "", tope);
  for (const s of tramos) {
    if (off <= s.desde + s.texto.length)
      return pos + BALA.length + Math.max(0, off - s.desde);
    pos += BALA.length + s.texto.length + 1;
  }
  return pos - 1;
}

/** Lee la casilla de vuelta: las tareas y en qué tarea va el cursor. */
export function leerPantalla(texto: string, cursor = 0) {
  const tareas: string[] = [];
  let i = 0;
  let off = 0;
  let visto = false;
  let pos = 0;
  for (const linea of texto.split("\n")) {
    let p = 0;
    let union: string | null = null;
    if (tareas.length && linea.startsWith(SANGRIA_DURA)) {
      p = 2;
      union = "";
    } else if (tareas.length && linea.startsWith(SANGRIA[0])) {
      p = linea.startsWith(SANGRIA) ? 2 : 1;
      union = " ";
    } else if (linea.startsWith("•")) {
      p = linea.startsWith(BALA) ? 2 : 1;
    }
    const contenido = linea.slice(p);
    let base = 0;
    if (union === null) tareas.push(contenido);
    else {
      base = tareas[tareas.length - 1].length + union.length;
      tareas[tareas.length - 1] += union + contenido;
    }
    if (!visto && cursor <= pos + linea.length) {
      i = tareas.length - 1;
      off = base + Math.max(0, cursor - pos - p);
      visto = true;
    }
    pos += linea.length + 1;
  }
  return { tareas, i, off };
}

/** Lo pegado que no cabe se parte en tareas que sí caben, por palabras. */
export function partirTarea(t: string, tope = TOPE_TAREA): string[] {
  const salida: string[] = [];
  let resto = t.trim();
  while (resto && !cabe(resto, tope)) {
    let corte = 0;
    for (let k = Math.min(tope * LINEAS_POR_TAREA, resto.length); k > 0; k--) {
      if (!cabe(resto.slice(0, k), tope)) continue;
      if (!corte) corte = k;
      if (resto[k] === " ") {
        corte = k;
        break;
      }
    }
    salida.push(resto.slice(0, corte).trimEnd());
    resto = resto.slice(corte).trimStart();
  }
  if (resto) salida.push(resto);
  return salida;
}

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
