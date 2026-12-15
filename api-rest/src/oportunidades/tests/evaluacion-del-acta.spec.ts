import { instruccionesDelAprendizaje } from '../aprendizajes/aprendizajes';
import {
  cruzarLaEvaluacion,
  nombresDeLaComparacion,
} from '../aprendizajes/cruzar-la-evaluacion';
import type { EvaluacionLeida } from '../aprendizajes/evaluacion';

// LO QUE EVALUÓ LA COMISIÓN (decisión 165, 14-12). Felipe: "una vez que se
// lee el acta, decir esto fue lo que evaluó la comisión, con los puntajes,
// con todo". El caso es la 1532886-7-LE26, la fiesta del funcionario de
// Quillón: acta del 11-12-2026 y la comparación que había el 10-12.

const COMPARACION = {
  lineas: [
    {
      nombre: '',
      oferentes: [
        {
          nombre: 'Valle del Sol Quillon SPA',
          es_tuya: true,
          puntaje: 98.8,
          probabilidad: 70,
          cumple_bases: 'dudoso',
        },
        {
          nombre: 'BPM EVENTOS SPA',
          puntaje: 100,
          probabilidad: 12,
          cumple_bases: 'no',
        },
        {
          nombre: 'BASILIC BANQUETERIA',
          puntaje: 95.9,
          probabilidad: 18,
          cumple_bases: 'dudoso',
        },
      ],
    },
  ],
};

const oferente = (
  de: Partial<EvaluacionLeida['lineas'][0]['oferentes'][0]>,
): EvaluacionLeida['lineas'][0]['oferentes'][0] => ({
  nombre: 'X',
  en_la_comparacion: '',
  precio: '',
  estado: 'evaluada',
  por_que_fuera: '',
  puntos: [],
  total: null,
  ...de,
});

const ACTA: EvaluacionLeida = {
  fecha: '2026-12-11',
  lineas: [
    {
      nombre: '',
      criterios: [
        { nombre: 'Experiencia', maximo: 20 },
        { nombre: 'Precio', maximo: 40 },
      ],
      oferentes: [
        oferente({
          nombre: 'VALLE DEL SOL QUILLÓN SPA',
          en_la_comparacion: 'Valle del Sol Quillon SPA',
          precio: '$11.890.000',
          estado: 'gano',
          // Si la IA lo llena sin que corresponda, no se muestra.
          por_que_fuera: 'no aplica',
          puntos: [20, 38.6],
          motivos: ['', ' Más cara que Basilic '],
          total: 98.6,
        }),
        oferente({ nombre: 'Basilic Banquetería SpA', total: 98.5 }),
        oferente({
          nombre: 'Distribuidora Nacional Ltda.',
          estado: 'fuera',
          por_que_fuera: 'Sin garantía',
          puntos: [null, null],
        }),
      ],
      que_lo_definio: ' El precio. ',
    },
  ],
};

describe('El cuadro de puntajes del acta', () => {
  it('copia los números del acta y pone al lado lo que se había pronosticado', () => {
    const e = cruzarLaEvaluacion(ACTA, COMPARACION, null);
    expect(e?.fecha).toBe('2026-12-11');
    expect(e?.lineas[0].que_lo_definio).toBe('El precio.');
    const [valle, basilic, nacional] = e?.lineas[0].oferentes ?? [];
    expect(valle).toEqual({
      nombre: 'VALLE DEL SOL QUILLÓN SPA',
      es_tuya: true,
      precio: '$11.890.000',
      estado: 'gano',
      por_que_fuera: '',
      puntos: [20, 38.6],
      motivos: ['', 'Más cara que Basilic'],
      total: 98.6,
      comparado: 'Valle del Sol Quillon SPA',
      pronostico: {
        puntaje: 98.8,
        probabilidad: 70,
        cumple_bases: 'dudoso',
        // La comparación no trae sus criterios: no se sabe cuál es cuál.
        puntos: [null, null],
      },
    });
    // La IA no dijo cuál era: se reconoce por el nombre. Lo que el acta no
    // trae queda en null, uno por criterio: nunca se calcula.
    expect(basilic).toMatchObject({
      es_tuya: false,
      puntos: [null, null],
      pronostico: { puntaje: 95.9 },
    });
    expect(nacional).toMatchObject({
      estado: 'fuera',
      por_que_fuera: 'Sin garantía',
      total: null,
      pronostico: null,
    });
  });

  it('pone los puntos pronosticados en cada criterio: nota × peso', () => {
    // Felipe, 14-12: "una sola matriz que tuviera lo que fue realmente y el
    // pronóstico, lo que fue punto por punto".
    const conNotas = {
      criterios: [
        { nombre: 'Experiencia del oferente', peso: 20 },
        { nombre: 'Oferta económica', peso: 40 },
      ],
      lineas: [
        {
          nombre: '',
          oferentes: [
            {
              ...COMPARACION.lineas[0].oferentes[0],
              notas: [
                { criterio: 1, nota: 100 },
                { criterio: 2, nota: 97 },
              ],
            },
            // Basilic: sin nota del precio.
            {
              ...COMPARACION.lineas[0].oferentes[2],
              notas: [{ criterio: 1, nota: 50 }],
            },
          ],
        },
      ],
    };
    const e = cruzarLaEvaluacion(ACTA, conNotas, null);
    const [valle, basilic] = e?.lineas[0].oferentes ?? [];
    expect(valle.pronostico?.puntos).toEqual([20, 38.8]);
    expect(basilic.pronostico?.puntos).toEqual([10, null]);
    // Si el acta trae otros criterios que la comparación, no se adivina.
    const otroActa = {
      ...ACTA,
      lineas: [
        {
          ...ACTA.lineas[0],
          criterios: [
            ...ACTA.lineas[0].criterios,
            { nombre: 'Plazo', maximo: 5 },
          ],
        },
      ],
    };
    expect(
      cruzarLaEvaluacion(otroActa, conNotas, null)?.lineas[0].oferentes[0]
        .pronostico?.puntos,
    ).toEqual([null, null, null]);
  });

  it('sin comparación, la empresa se reconoce por su razón social', () => {
    const e = cruzarLaEvaluacion(ACTA, null, 'Valle del Sol Quillon SPA');
    expect(e?.lineas[0].oferentes.map((o) => o.es_tuya)).toEqual([
      true,
      false,
      false,
    ]);
    expect(e?.lineas[0].oferentes[0].pronostico).toBeNull();
  });

  it('con varias líneas, el pronóstico es el de la misma línea', () => {
    const linea = (nombre: string, puntaje: number) => ({
      nombre,
      oferentes: [{ nombre: 'TEXTUM', puntaje }],
    });
    const enElActa = (nombre: string) => ({
      ...ACTA.lineas[0],
      nombre,
      oferentes: [oferente({ nombre: 'Textum Ltda.' })],
    });
    const e = cruzarLaEvaluacion(
      {
        fecha: 'diciembre',
        lineas: [enElActa('Línea 2'), enElActa('Línea 1'), enElActa('Otra')],
      },
      { lineas: [linea('Línea 1', 99), linea('Línea 2', 80)] },
      null,
    );
    expect(
      e?.lineas.map((l) => l.oferentes[0].pronostico?.puntaje ?? null),
    ).toEqual([80, 99, null]);
    // Una fecha que no es una fecha no se muestra.
    expect(e?.fecha).toBeNull();
  });

  it('sin oferentes en el acta, o con una respuesta sin el cuadro, no hay evaluación', () => {
    expect(
      cruzarLaEvaluacion({ fecha: '', lineas: [] }, COMPARACION, null),
    ).toBeNull();
    expect(cruzarLaEvaluacion(undefined, COMPARACION, null)).toBeNull();
  });

  it('la IA copia del acta, sin calcular, y recibe los nombres de la comparación', () => {
    const t = instruccionesDelAprendizaje({
      codigo: '1532886-7-LE26',
      nombre: 'Fiesta del funcionario',
      organismo: null,
      criterios: [],
      teDejanFuera: [],
      prediccion: '',
      comparados: nombresDeLaComparacion(COMPARACION),
    });
    expect(t).toContain('COPIADO del acta. No calcules');
    expect(t).toContain('«Valle del Sol Quillon SPA», «BPM EVENTOS SPA»');
    expect(
      nombresDeLaComparacion({ oferentes: [{ nombre: 'DE ANTES' }] }),
    ).toEqual(['DE ANTES']);
    expect(nombresDeLaComparacion(null)).toEqual([]);
  });
});
