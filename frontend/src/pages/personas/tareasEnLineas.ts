// Las tareas del Plan del día en líneas con su punto (doc 10 §21,
// 05-12-2026). Lo puro, aparte de la casilla para probarlo.

/** Caracteres por línea en las casillas Tarea AM y Tarea PM. Medido el
 *  05-12-2026 en la columna de 15rem con letra de 12 px: 28 caben hasta en
 *  MAYÚSCULAS (≈7,1 px por letra) y la hoja impresa tiene más espacio. */
export const TOPE_TAREA = 28;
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
