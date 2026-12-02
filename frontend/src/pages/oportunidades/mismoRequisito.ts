import { normalizeText } from "../../utils/searchMatch";

// EL MISMO REQUISITO CON OTRAS PALABRAS (decisión 151 del doc 17, 01-12).
// Felipe, con la 1532886-7-LE26: el OS10 salía dos veces en «Validar todo»,
// una de la lista de las bases («…ante OS10 de Carabineros») y otra de la
// validación («…ante OS10 de Carabineros de Chile, vigente»). Antes se
// comparaban los nombres exactos; ahora, sus palabras con contenido.

const SIN_CONTENIDO = new Set([
  "de",
  "del",
  "la",
  "las",
  "el",
  "los",
  "y",
  "o",
  "u",
  "a",
  "al",
  "en",
  "con",
  "por",
  "para",
  "que",
  "se",
  "su",
  "sus",
  "un",
  "una",
  "e",
  "vigente",
  "vigentes",
  "copia",
  "chile",
]);

const palabras = (t: string): Set<string> =>
  new Set(
    normalizeText(t)
      .replace(/[^a-z0-9ñ ]+/g, " ")
      .split(/\s+/)
      .filter((p) => (p.length > 1 || /\d/.test(p)) && !SIN_CONTENIDO.has(p)),
  );

/** ¿Dos nombres hablan del mismo requisito? Sí, si las palabras con
 *  contenido del más corto están casi todas (85 % o más) en el otro. */
export const mismoRequisito = (a: string, b: string): boolean => {
  const pa = palabras(a);
  const pb = palabras(b);
  const [corto, largo] = pa.size <= pb.size ? [pa, pb] : [pb, pa];
  if (corto.size === 0) return false;
  let comunes = 0;
  for (const p of corto) if (largo.has(p)) comunes += 1;
  return comunes / corto.size >= 0.85;
};
