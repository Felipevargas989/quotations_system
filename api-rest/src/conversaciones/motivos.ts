/** Por qué se cierra un chat (doc 28 §16). Una lista corta: sirve para
 *  contar. El nombre que se lee lo pone la pantalla. */
export const MOTIVOS_DE_CIERRE = [
  'vendido',
  'consulta',
  'sin_cupo',
  'precio',
  'no_respondio',
  'ayuda',
  'spam',
  'otro',
] as const;

export type MotivoDeCierre = (typeof MOTIVOS_DE_CIERRE)[number];
