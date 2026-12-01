// Mercado Público no acepta archivos con nombres de más de 70 caracteres
// (Felipe, 01-12-2026, al subir la 3567-50-LE26: «Apareció una nueva
// regla»). El ZIP sale con cada nombre ya corto, para subirlo tal cual.
// Decisión 149 del doc 17.

export const MAX_NOMBRE_DEL_PORTAL = 70;

/** El código de la licitación sobra en el nombre: ya va en la postulación. */
const CODIGO = /\s*\b\d{3,7}-\d{1,4}-[A-Z]{2,4}\d{2}\b/g;
/** Comillas y signos que algunos portales rechazan. */
const SIGNOS = /[“”"«»'‘’¿?:*|<>\\]/g;

const separar = (nombre: string): { base: string; ext: string } => {
  const punto = nombre.lastIndexOf('.');
  return punto > 0 && nombre.length - punto <= 6
    ? { base: nombre.slice(0, punto), ext: nombre.slice(punto) }
    : { base: nombre, ext: '' };
};

/** Corta en el último espacio que cabe, sin dejar una palabra a medias ni
 *  un paréntesis abierto. */
const recortar = (texto: string, largo: number): string => {
  const letras = [...texto];
  if (letras.length <= largo) return texto;
  let corte = letras.slice(0, Math.max(largo, 1)).join('');
  const espacio = corte.lastIndexOf(' ');
  if (espacio > largo / 2) corte = corte.slice(0, espacio);
  if (corte.lastIndexOf('(') > corte.lastIndexOf(')')) {
    corte = corte.slice(0, corte.lastIndexOf('('));
  }
  return corte.replace(/[\s\-_.,;(]+$/u, '');
};

/** El nombre de un archivo, con 70 caracteres o menos y la misma extensión.
 *  Si hay que cortar, sale « - firmado» primero y se corta en un espacio. */
export const nombreParaElPortal = (
  nombre: string,
  max = MAX_NOMBRE_DEL_PORTAL,
): string => {
  const { base, ext } = separar(nombre);
  let limpio = base.replace(SIGNOS, '').replace(/\s+/g, ' ').trim();
  if ([...limpio].length + ext.length > max) {
    limpio = limpio.replace(CODIGO, '').replace(/\s+/g, ' ').trim();
  }
  if ([...limpio].length + ext.length <= max) return `${limpio}${ext}`;
  // Todo lo del ZIP va firmado: « - firmado» cede su lugar al nombre.
  limpio = limpio.replace(/ - firmado$/i, '');
  return `${recortar(limpio, max - ext.length)}${ext}`;
};

/** Acorta el nombre (la parte después de la última «/») de cada archivo del
 *  ZIP, sin tocar las carpetas. Si dos quedan iguales en la misma carpeta,
 *  el segundo lleva « (2)», sin pasarse del largo. */
export const conNombresDelPortal = <T extends { nombre: string }>(
  archivos: T[],
  max = MAX_NOMBRE_DEL_PORTAL,
): T[] => {
  const usados = new Set<string>();
  return archivos.map((a) => {
    const corte = a.nombre.lastIndexOf('/');
    const carpeta = corte >= 0 ? a.nombre.slice(0, corte + 1) : '';
    const original = a.nombre.slice(corte + 1);
    let corto = nombreParaElPortal(original, max);
    for (let n = 2; usados.has((carpeta + corto).toLowerCase()); n++) {
      const marca = ` (${n})`;
      const { base, ext } = separar(nombreParaElPortal(original, max));
      corto = `${recortar(base, max - ext.length - marca.length)}${marca}${ext}`;
    }
    usados.add((carpeta + corto).toLowerCase());
    return { ...a, nombre: carpeta + corto };
  });
};
