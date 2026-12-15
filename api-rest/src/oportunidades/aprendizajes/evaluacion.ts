// LO QUE EVALUÓ LA COMISIÓN (decisión 165 del doc 17, 14-12). Felipe, con la
// 1532886-7-LE26 recién adjudicada: "una vez que se lee el acta, decir esto
// fue lo que evaluó la comisión, con los puntajes, con todo... Primero tener
// como el pronóstico que hace la IA y luego tener lo que dice el acta".
// «Aprender del acta» devuelve además el cuadro de puntajes: quién ofertó, a
// qué precio, cuántos puntos le pusieron en cada criterio y quién quedó
// fuera. Los números se copian del acta: lo que no trae va en null, nunca
// calculado.
//
// Lo de aquí no llama a nadie: la forma y lo que se le pide a la IA. Cruzarlo
// con el pronóstico es de `cruzar-la-evaluacion.ts`.

export type EstadoEnElActa = 'gano' | 'evaluada' | 'fuera';

export const ESTADOS_EN_EL_ACTA: readonly EstadoEnElActa[] = [
  'gano',
  'evaluada',
  'fuera',
];

/** El cuadro de puntajes, como lo devuelve la IA. */
export type EvaluacionLeida = {
  /** El día de la evaluación, «2026-12-11»; vacío si no se ve. */
  fecha: string;
  lineas: Array<{
    /** El nombre de la línea; vacío si se adjudica completa. */
    nombre: string;
    /** El puntaje más alto que se podía sacar en cada criterio. */
    criterios: Array<{ nombre: string; maximo: number | null }>;
    oferentes: Array<{
      nombre: string;
      /** Su nombre en la comparación, tal cual; vacío si no estaba. */
      en_la_comparacion: string;
      precio: string;
      estado: EstadoEnElActa;
      /** Solo si quedó fuera. */
      por_que_fuera: string;
      /** En el orden de `criterios`. */
      puntos: Array<number | null>;
      /** Por qué perdió puntos en cada criterio, en hasta 4 palabras
       *  (decisión 166). */
      motivos?: string[];
      total: number | null;
    }>;
    /** Qué criterio separó a la ganadora de las demás, con los números. */
    que_lo_definio: string;
  }>;
};

const NUMERO_O_NADA = {
  anyOf: [{ type: 'number' }, { type: 'null' }],
} as const;

export const ESQUEMA_DE_LA_EVALUACION = {
  type: 'object',
  additionalProperties: false,
  properties: {
    fecha: { type: 'string' },
    lineas: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          nombre: { type: 'string' },
          criterios: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              properties: {
                nombre: { type: 'string' },
                maximo: NUMERO_O_NADA,
              },
              required: ['nombre', 'maximo'],
            },
          },
          oferentes: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              properties: {
                nombre: { type: 'string' },
                en_la_comparacion: { type: 'string' },
                precio: { type: 'string' },
                estado: { type: 'string', enum: [...ESTADOS_EN_EL_ACTA] },
                por_que_fuera: { type: 'string' },
                puntos: { type: 'array', items: NUMERO_O_NADA },
                motivos: { type: 'array', items: { type: 'string' } },
                total: NUMERO_O_NADA,
              },
              required: [
                'nombre',
                'en_la_comparacion',
                'precio',
                'estado',
                'por_que_fuera',
                'puntos',
                'motivos',
                'total',
              ],
            },
          },
          que_lo_definio: { type: 'string' },
        },
        required: ['nombre', 'criterios', 'oferentes', 'que_lo_definio'],
      },
    },
  },
  required: ['fecha', 'lineas'],
} as const;

/** Lo que se le pide sobre el cuadro de puntajes. `nombres`: los oferentes
 *  de la comparación, para reconocerlos en el acta. */
export const instruccionesDeLaEvaluacion = (nombres: string[]): string[] => [
  '- evaluacion: el cuadro de puntajes de la comisión, COPIADO del acta. No calcules, no completes y no corrijas ningún número: si el acta no trae un puntaje, va null.',
  '  - fecha: el día en que evaluó la comisión, como AAAA-MM-DD; vacío si no se ve.',
  '  - lineas: una por cada línea que se adjudica por separado, con su nombre; si la licitación se adjudica completa, una sola con el nombre vacío.',
  '  - criterios: los del cuadro, en su orden, con un nombre corto, y "maximo", el puntaje más alto que se podía sacar en cada uno (null si no se ve).',
  '  - oferentes: todos los que presentaron oferta en esa línea, también los que quedaron fuera. "nombre": como sale en el acta. "precio": el total ofertado, como «$11.890.000», y si el acta lo dice, «neto» o «IVA incluido»; vacío si no se ve. "estado": "gano" si se le adjudicó (o la comisión propone adjudicarle), "fuera" si la declararon inadmisible o no la evaluaron, "evaluada" si la evaluaron y no ganó. "por_que_fuera": en pocas palabras, solo si quedó fuera.',
  '  - puntos: un número por criterio, en el orden de "criterios": los puntos que sumaron al total, ya ponderados. Si el acta solo trae la nota sin ponderar, esa nota. "total": el puntaje final del acta.',
  '  - motivos: uno por criterio, en el mismo orden: por qué no sacó el máximo, en hasta 4 palabras y solo con lo que dice el acta («Queda a más de 25 km», «Sin respaldo»); vacío si sacó el máximo, si el acta no lo explica o si es el precio.',
  nombres.length > 0
    ? `  - en_la_comparacion: cuál de estos oferentes es, copiado letra por letra; vacío si no está: ${nombres.map((n) => `«${n}»`).join(', ')}.`
    : '  - en_la_comparacion: vacío.',
  '  - que_lo_definio: una o dos frases cortas: qué criterio separó a la ganadora de la segunda, y por qué quedó atrás cada una de las demás, con los números del acta. Aquí sí van los nombres de las empresas. Si nadie ganó, por qué.',
  '  - Si los documentos no dicen quién ofertó, "lineas" va vacía.',
];
