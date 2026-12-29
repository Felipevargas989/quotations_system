import {
  esperaAlEquipo,
  filtroDeBelia,
  filtroParaElEquipo,
  quePide,
} from '../para-el-equipo';

/**
 * LO QUE ESPERA A UNA PERSONA (doc 28 §43). Lo que no puede fallar: que un
 * chat derivado se pierda porque lo último fue el «lo consultamos» de BelIA.
 */
const SOLA = { id: 1, activo: true, belia: 'sola', cuando: 'siempre' } as const;
const SUGIERE = { ...SOLA, id: 2, belia: 'sugiere' } as const;
const NOCHE = { ...SOLA, id: 3, cuando: 'noche' } as const;
const AL_MEDIODIA = new Date('2026-12-24T15:00:00Z');
const CALLADA =
  'and(ultimo_sentido.eq.entra,ultimo_mensaje_en.lt.2026-12-24T14:55:00.000Z)';
const chat = (c: object = {}) =>
  ({
    estado: 'nueva',
    ultimo_sentido: 'entra',
    espera_equipo_en: null,
    ultimo_mensaje_en: '2026-12-24T14:58:00Z',
    ...c,
  }) as Parameters<typeof esperaAlEquipo>[1];
const DESDE = '2026-12-24T12:00:00Z';

describe('esperaAlEquipo', () => {
  it.each([
    [
      'derivado, con el «lo consultamos» al final',
      SOLA,
      { estado: 'persona', ultimo_sentido: 'sale', espera_equipo_en: DESDE },
      true,
    ],
    [
      'derivado, y Bela siguió con otra cosa',
      SOLA,
      { estado: 'belia', ultimo_sentido: 'sale', espera_equipo_en: DESDE },
      true,
    ],
    [
      'lo lleva una persona y el cliente escribió',
      SOLA,
      { estado: 'persona' },
      true,
    ],
    [
      'lo lleva una persona y ya contestó',
      SOLA,
      { estado: 'persona', ultimo_sentido: 'sale' },
      false,
    ],
    ['nuevo, donde Bela contesta sola', SOLA, {}, false],
    [
      'nuevo, y Bela lleva más de 5 minutos callada (§88)',
      SOLA,
      { ultimo_mensaje_en: '2026-12-24T14:54:00Z' },
      true,
    ],
    [
      'Bela ya contestó hace rato',
      SOLA,
      { ultimo_sentido: 'sale', ultimo_mensaje_en: DESDE },
      false,
    ],
    ['nuevo, donde Bela solo sugiere', SUGIERE, {}, true],
    ['nuevo de día, donde Bela solo atiende de noche', NOCHE, {}, true],
    ['cerrado', SOLA, { estado: 'cerrada', espera_equipo_en: DESDE }, false],
  ])('%s', (_que, canal, c, espera) => {
    expect(esperaAlEquipo(canal, chat(c), AL_MEDIODIA)).toBe(espera);
  });

  it('el filtro de la base pide lo mismo', () => {
    expect(filtroParaElEquipo([SOLA, SUGIERE, NOCHE], AL_MEDIODIA)).toBe(
      'espera_equipo_en.not.is.null,' +
        CALLADA +
        ',' +
        'and(ultimo_sentido.eq.entra,estado.eq.nueva,canal_id.in.(2,3)),' +
        'and(ultimo_sentido.eq.entra,estado.eq.persona,canal_id.in.(1,2,3))',
    );
    expect(filtroParaElEquipo([], AL_MEDIODIA)).toBe(
      `espera_equipo_en.not.is.null,${CALLADA}`,
    );
  });
});

it('los de Bela son los que contesta sola ahora', () => {
  expect(filtroDeBelia([SOLA, SUGIERE, NOCHE], AL_MEDIODIA)).toBe(
    'and(estado.eq.nueva,espera_equipo_en.is.null,canal_id.in.(1)),' +
      'and(estado.eq.belia,espera_equipo_en.is.null,canal_id.in.(1,2,3))',
  );
  // De noche también lleva lo que pasó y nadie ha tomado (§97).
  expect(filtroDeBelia([SOLA], new Date('2026-12-24T23:00:00Z'))).toBe(
    'and(estado.eq.nueva,canal_id.in.(1)),' +
      'and(estado.eq.persona,vuelve_a.eq.nueva,espera_equipo_en.not.is.null,ultimo_sentido.eq.sale,canal_id.in.(1)),' +
      'and(estado.eq.belia,canal_id.in.(1)),' +
      'and(estado.eq.persona,vuelve_a.eq.belia,espera_equipo_en.not.is.null,ultimo_sentido.eq.sale,canal_id.in.(1))',
  );
  // Sin ninguno, la lista va vacía: no todos.
  expect(filtroDeBelia([{ ...SOLA, belia: 'apagada' }])).toBe('id.eq.0');
});

it('pedir «Bela» trae los suyos, no los de una persona', () => {
  jest.useFakeTimers({ now: AL_MEDIODIA });
  const { de, asi, deBelia } = quePide([SOLA], undefined, 'belia');
  expect({ de, asi }).toEqual({ de: 'todos', asi: [deBelia] });
  expect(quePide([SOLA], 'equipo', 'mias')).toMatchObject({
    de: 'mias',
    asi: [filtroParaElEquipo([SOLA])],
  });
  jest.useRealTimers();
});
