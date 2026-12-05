// EL REGISTRO DE LAS DECISIONES (decisión 113 del doc 17): el ciclo de
// aprendizaje del semáforo. Felipe: «vayamos dejando registro de todas las
// licitaciones que he ido descartando, de todas las que me interesa y saco
// las bases y de todas las que he postulado para identificar patrones y
// poder afinar el semáforo».
//
// Cada decisión la anotan dos triggers de la base (migración 175), con el
// color y la razón de la IA de ese momento. El motor solo pone el porqué de
// un descarte: llega con el mismo cambio de estado (`PATCH :id` con
// `motivo`), elegido en el modal que se abre al descartar.

/** El porqué de un descarte. Desde la decisión 162 (05-12-2026, migración
 *  233), también «no_me_conviene» y «fecha_ocupada». */
export const MOTIVOS_DEL_DESCARTE = [
  'no_es_lo_mio',
  'muy_chica',
  'no_me_conviene',
  'fecha_ocupada',
  'muy_lejos',
  'no_alcanzo',
  'otro',
] as const;

export type MotivoDelDescarte = (typeof MOTIVOS_DEL_DESCARTE)[number];

/** Los descartes que NO dicen que el color estuviera mal: la oportunidad
 *  calzaba, pero la fecha estaba tomada o no se alcanzó a postular. No
 *  cuentan como verdes descartadas y la IA no aprende de ellos (162). */
export const DESCARTES_SIN_CULPA_DEL_COLOR: ReadonlySet<string> = new Set([
  'fecha_ocupada',
  'no_alcanzo',
]);

/** Largo máximo de la línea que se escribe con «Otro». */
export const LARGO_DEL_DETALLE = 200;
