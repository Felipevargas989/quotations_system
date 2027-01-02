import { EstadiasDeAlohaService } from '../estadias.service';

/**
 * DISPONIBILIDAD Y VALOR (doc 28 §20 y §21). Lo que no puede fallar: que nunca
 * salga un precio que Aloha no dio, ni una estadía que no se puede vender.
 */
const TARIFAS = [
  { id: 'des', label: 'Cabaña con desayuno' },
  { id: 'alm', label: 'Cabaña con desayuno y almuerzo' },
];
const TIPOS = [
  { id: 'u6', label: 'Cabaña para 6 personas', cupo: 6 },
  { id: 'u2', label: 'Cabaña para 2  Personas', cupo: 2 },
  { id: 'u4', label: 'Cabaña para 4 personas', cupo: 4 },
];
const COTIZACION = {
  available: true,
  total: { amount: '156000', currency: 'CLP' },
  warnings: [] as object[],
};

const armar = (
  o: {
    quedan?: Record<string, number>;
    /** Lo que queda llegando ese día, si es distinto. */
    quedanEl?: Record<string, Record<string, number>>;
    cot?: object;
    conectado?: boolean;
    /** Solo hay cabaña llegando estos días. */
    solo?: string[];
    noches?: number;
  } = {},
) => {
  const quedan = o.quedan ?? { u2: 1, u4: 3, u6: 2 };
  const hay = (p: { from?: string; to?: string }) =>
    !o.solo ||
    (o.solo.includes(p.from ?? '') &&
      (!o.noches ||
        Date.parse(p.to ?? '') - Date.parse(p.from ?? '') ===
          o.noches * 86_400_000));
  const llamar = jest.fn<Promise<unknown>, [string, object]>((que, p) =>
    Promise.resolve(
      que === 'check_availability'
        ? {
            units: {
              items: TIPOS.map(({ cupo, ...unit }) => {
                const q =
                  o.quedanEl?.[(p as { from?: string }).from ?? ''] ?? quedan;
                return {
                  unit,
                  available: hay(p) && !!q[unit.id],
                  remaining: q[unit.id] ?? 0,
                  max_occupancy: cupo,
                  rate_plans: TARIFAS,
                };
              }),
            },
          }
        : (o.cot ?? COTIZACION),
    ),
  );
  const conector = {
    usaAloha: (empresa: number) => empresa === 1,
    conAloha: jest.fn((_e: number, leer: (l: typeof llamar) => unknown) =>
      Promise.resolve(o.conectado === false ? null : leer(llamar)),
    ),
  };
  const aloha = {
    conectado: true,
    unidades: jest
      .fn()
      .mockResolvedValue(
        TIPOS.map((t) => ({ id: t.id, name: t.label, max_occupancy: t.cupo })),
      ),
    libres: jest.fn().mockResolvedValue(
      Object.entries(quedan).map(([unit_id, n]) => ({
        unit_id,
        available: n > 0,
        remaining_capacity: n,
      })),
    ),
  };
  const servicio = new EstadiasDeAlohaService(
    aloha as never,
    conector as never,
    { get: () => 'prop' } as never,
  );
  const ver = (
    personas: number | null = 2,
    llegada = '2027-01-05',
    salida = '2027-01-07',
  ) => servicio.ver(1, llegada, salida, personas, '2026-12-22');
  const cotizo = () =>
    llamar.mock.calls.filter(([q]) => q === 'quote_stay').length;
  return { servicio, conector, llamar, ver, cotizo };
};

it('da la cabaña que corresponde con las dos tarifas de la casa', async () => {
  const { ver, llamar } = armar();
  expect(await ver()).toMatchObject({
    noches: 2,
    cabanas: [
      {
        cabana: 'Cabaña para 2 Personas',
        libres: 1,
        opciones: [
          { tarifa: 'Cabaña con desayuno', total: 156000 },
          { tarifa: 'Cabaña con desayuno y almuerzo', total: 156000 },
        ],
      },
    ],
  });
  expect(llamar).toHaveBeenCalledWith('quote_stay', {
    property_id: 'prop',
    unit_id: 'u2',
    rate_plan_id: 'des',
    start_date: '2027-01-05',
    end_date: '2027-01-07',
    adults: 2,
  });
});

describe('el valor por noche (§85)', () => {
  /** Lo que vale cada noche, desde el 5 de enero. */
  const conNoches = async (...valen: number[]) => {
    const { ver, llamar } = armar();
    const normal = llamar.getMockImplementation()!;
    llamar.mockImplementation((que, p) => {
      if (que !== 'quote_stay') return normal(que, p);
      const { start_date, end_date } = p as Record<string, string>;
      const n = (Date.parse(end_date) - Date.parse(start_date)) / 86_400_000;
      const amount = String(valen.slice(0, n).reduce((a, b) => a + b, 0));
      return Promise.resolve({
        ...COTIZACION,
        total: { amount, currency: 'CLP' },
        // Una noche sola no se vende, pero Aloha dice cuánto vale.
        warnings: n === 1 ? [{ code: 'RATE_PLAN_MIN_STAY', min_stay: 2 }] : [],
      });
    });
    return ver();
  };

  it('lo da si todas las noches valen igual', async () => {
    expect(await conNoches(130000, 130000)).toMatchObject({
      cabanas: [{ opciones: [{ total: 260000, por_noche: 130000 }, {}] }],
    });
  });

  it('nunca da un promedio', async () => {
    const r = JSON.stringify(await conNoches(130000, 100000));
    expect(r).toContain('230000');
    expect(r).not.toContain('por_noche');
  });
});

it('5 personas van en la de 6', async () => {
  expect(await armar().ver(5)).toMatchObject({
    cabanas: [{ cabana: 'Cabaña para 6 personas' }],
  });
});

it('si no queda la suya ofrece la que sigue y lo dice', async () => {
  expect(await armar({ quedan: { u4: 1 } }).ver()).toMatchObject({
    cabanas: [{ cabana: 'Cabaña para 4 personas' }],
    aviso: expect.stringContaining('más grande') as string,
  });
});

it('sin saber cuántos son dice lo que queda de cada una, sin precio', async () => {
  const { ver, cotizo } = armar({ quedan: { u4: 3, u6: 2 } });
  expect(await ver(null)).toMatchObject({
    dias: 'martes 5 de enero al jueves 7 de enero',
    cabanas: [
      { cabana: 'Cabaña para 4 personas', opciones: [] },
      { cabana: 'Cabaña para 6 personas', opciones: [] },
    ],
    aviso: expect.stringContaining('cuántas personas') as string,
  });
  expect(cotizo()).toBe(0);
});

it('si no queda, trae las fechas vecinas que sí tienen, con su valor', async () => {
  const { ver } = armar({ solo: ['2027-01-06', '2027-01-12'], noches: 2 });
  expect(await ver()).toMatchObject({
    cabanas: [],
    otras_fechas: [
      {
        llegada: '2027-01-06',
        salida: '2027-01-08',
        cabanas: [{ opciones: [{ total: 156000 }, { total: 156000 }] }],
      },
      { llegada: '2027-01-12', salida: '2027-01-14' },
    ],
  });
});

it('no ofrece fechas vecinas de hoy o ya pasadas', async () => {
  const { ver } = armar({ solo: ['2026-12-21', '2026-12-22'] });
  expect(await ver(2, '2026-12-23', '2026-12-25')).not.toHaveProperty(
    'otras_fechas',
  );
});

it('una noche menos solo si quedan 2 o más', async () => {
  const { ver } = armar({ solo: ['2027-01-05'], noches: 2 });
  expect(await ver(2, '2027-01-05', '2027-01-08')).toMatchObject({
    otras_fechas: [{ llegada: '2027-01-05', salida: '2027-01-07' }],
  });
});

it('sin cabañas libres no pide precios', async () => {
  const { ver, cotizo } = armar({ quedan: {} });
  expect(await ver()).toMatchObject({ cabanas: [] });
  expect(cotizo()).toBe(0);
});

it.each([
  ['a $0', { total: { amount: '0', currency: 'CLP' } }],
  ['en otra moneda', { total: { amount: '90', currency: 'USD' } }],
  ['sin total', { total: null }],
  ['que ya no está', { available: false }],
  [
    'pasada la hora de corte',
    { warnings: [{ code: 'BOOKING_CUTOFF_PASSED' }] },
  ],
])('nunca ofrece una %s', async (_q, cambio) => {
  const { ver } = armar({ cot: { ...COTIZACION, ...cambio } });
  expect(await ver()).toMatchObject({ cabanas: [{ opciones: [] }] });
});

it('una tarifa cerrada para esos días lo dice, sin precio', async () => {
  const { ver } = armar({
    cot: {
      ...COTIZACION,
      warnings: [{ code: 'RATE_PLAN_CLOSED_TO_ARRIVAL', date: '2027-01-05' }],
    },
  });
  const r = JSON.stringify(await ver());
  expect(r).toContain('no se puede llegar el martes 5 de enero');
  expect(r).not.toContain('"total"');
});

it('con todas, cada cabaña que queda trae su valor, aunque falten personas', async () => {
  const { servicio, llamar } = armar({ quedan: { u4: 3, u6: 2 } });
  for (const personas of [null, 5]) {
    const r = await servicio.ver(
      1,
      '2027-01-05',
      '2027-01-07',
      personas,
      '2026-12-22',
      true,
    );
    expect('cabanas' in r && r.cabanas.map((c) => c.cabana)).toEqual([
      'Cabaña para 4 personas',
      'Cabaña para 6 personas',
    ]);
    expect(
      'cabanas' in r &&
        r.cabanas.every((c) => c.opciones.every((o) => o.total)),
    ).toBe(true);
  }
  // Nunca se cotiza una cabaña con más gente que su cupo.
  expect(llamar).toHaveBeenCalledWith(
    'quote_stay',
    expect.objectContaining({ unit_id: 'u4', adults: 4 }),
  );
});

it('con menos noches que el mínimo dice el mínimo, sin precio', async () => {
  const { ver } = armar({
    cot: {
      ...COTIZACION,
      warnings: [{ code: 'RATE_PLAN_MIN_STAY', min_stay: 2 }],
    },
  });
  const r = await ver(2, '2027-01-05', '2027-01-06');
  expect(r).toMatchObject({
    cabanas: [{ opciones: [{ minimo_de_noches: 2 }, {}] }],
  });
  expect(JSON.stringify(r)).not.toContain('total');
});

describe('la noche suelta del fin de semana (Felipe, 27-12-2026)', () => {
  const MINIMO = {
    cot: {
      ...COTIZACION,
      warnings: [{ code: 'RATE_PLAN_MIN_STAY', min_stay: 2 }],
    },
  };
  it('el sábado se vende si el viernes quedan menos', async () => {
    const { ver } = armar({
      ...MINIMO,
      quedanEl: { '2027-01-15': { u2: 0, u4: 1, u6: 2 } },
    });
    const r = await ver(2, '2027-01-16', '2027-01-17');
    expect(r).toMatchObject({
      cabanas: [{ unidad_id: 'u2', opciones: [{ total: 156000 }, {}] }],
    });
    expect(JSON.stringify(r)).not.toContain('minimo_de_noches');
  });
  it('el sábado, con el viernes igual de libre, pide el mínimo', async () => {
    const { ver } = armar(MINIMO);
    const r = await ver(2, '2027-01-16', '2027-01-17');
    expect(r).toMatchObject({
      cabanas: [{ opciones: [{ minimo_de_noches: 2 }, {}] }],
    });
    expect(JSON.stringify(r)).not.toContain('total');
  });
  it('el viernes se vende si el sábado quedan menos', async () => {
    const { ver } = armar({
      ...MINIMO,
      quedanEl: { '2027-01-16': { u2: 0, u4: 3, u6: 2 } },
    });
    const r = await ver(2, '2027-01-15', '2027-01-16');
    expect(r).toMatchObject({
      cabanas: [{ unidad_id: 'u2', opciones: [{ total: 156000 }, {}] }],
    });
    expect(JSON.stringify(r)).not.toContain('minimo_de_noches');
  });
  it('el viernes, con el sábado igual de libre, pide el mínimo', async () => {
    const { ver } = armar({
      ...MINIMO,
      quedanEl: { '2027-01-14': { u2: 0, u4: 0, u6: 0 } },
    });
    const r = await ver(2, '2027-01-15', '2027-01-16');
    expect(JSON.stringify(r)).toContain('minimo_de_noches');
    expect(JSON.stringify(r)).not.toContain('total');
  });
  it.each([
    ['un 31 de diciembre que cae viernes', '2027-12-31', '2028-01-01'],
    ['un jueves', '2027-01-14', '2027-01-15'],
  ])('%s no se suelta', async (_, llegada, salida) => {
    const { ver } = armar({
      ...MINIMO,
      quedanEl: { [salida]: { u2: 0, u4: 0, u6: 0 } },
    });
    const r = await ver(2, llegada, salida);
    expect(JSON.stringify(r)).toContain('minimo_de_noches');
    expect(JSON.stringify(r)).not.toContain('total');
  });
});

describe('pidió dos noches y solo queda una (doc 28 §104)', () => {
  const NO = { u2: 0, u4: 0, u6: 0 };
  const DOS = { u2: 1, u4: 0, u6: 0 };
  /** Aloha: la estadía de dos noches no queda; por noche, lo que se diga. */
  const pide = async (
    llegada: string,
    salida: string,
    una: Record<string, number>,
    otra: Record<string, number>,
  ) => {
    const { ver, llamar } = armar({ quedan: NO });
    const normal = llamar.getMockImplementation()!;
    llamar.mockImplementation(async (que, p) => {
      const { from, to } = p as { from: string; to: string };
      const r = (await normal(que, p)) as {
        units?: { items: { unit: { id: string } }[] };
      };
      const sola = Date.parse(to) - Date.parse(from) === 86_400_000;
      if (que !== 'check_availability' || !sola) return r;
      const q = from === llegada ? una : otra;
      return {
        units: {
          items: r.units!.items.map((u) => ({
            ...u,
            available: !!q[u.unit.id],
            remaining: q[u.unit.id],
          })),
        },
      };
    });
    const visto = await ver(2, llegada, salida);
    return 'otras_fechas' in visto
      ? visto.otras_fechas?.map((o) => [o.llegada, o.salida])
      : undefined;
  };

  it('el viernes, con el sábado vendido, se ofrece', async () => {
    expect(await pide('2027-01-01', '2027-01-03', DOS, NO)).toEqual([
      ['2027-01-01', '2027-01-02'],
    ]);
  });
  it('el sábado, con el viernes vendido, también', async () => {
    expect(await pide('2027-01-01', '2027-01-03', NO, DOS)).toEqual([
      ['2027-01-02', '2027-01-03'],
    ]);
  });
  it('con las dos igual de libres no se parte', async () => {
    expect(await pide('2027-01-01', '2027-01-03', DOS, DOS)).toBeUndefined();
  });
  it('el 31 de diciembre no se suelta', async () => {
    expect(await pide('2026-12-31', '2027-01-02', DOS, NO)).toBeUndefined();
  });
});

it('sin conectar dice qué queda, sin precio', async () => {
  const { ver, cotizo } = armar({ conectado: false });
  expect(await ver()).toMatchObject({
    cabanas: [{ cabana: 'Cabaña para 2 Personas', opciones: [] }],
    aviso: expect.stringContaining('Hay cabaña libre') as string,
  });
  expect(cotizo()).toBe(0);
});

it.each([
  ['fecha pasada', 2, '2026-12-01', '2026-12-03'],
  ['salida antes', 2, '2027-01-05', '2027-01-05'],
  ['fecha que no existe', 2, '2027-02-30', '2027-03-02'],
  ['personas sin número', NaN, '2027-01-05', '2027-01-07'],
  ['no caben', 7, '2027-01-05', '2027-01-07'],
  ['muy larga', 2, '2027-01-05', '2027-03-07'],
])('%s: devuelve el problema', async (_q, personas, llegada, salida) => {
  const { ver, llamar, cotizo } = armar();
  expect(await ver(personas, llegada, salida)).toHaveProperty('problema');
  expect(cotizo()).toBe(0);
  if (personas !== 7) expect(llamar).not.toHaveBeenCalled();
});

it('otra empresa no ve las cabañas de esta', async () => {
  const { servicio, conector } = armar();
  expect(
    await servicio.ver(51, '2027-01-05', '2027-01-07', 2, '2026-12-22'),
  ).toHaveProperty('problema');
  expect(conector.conAloha).not.toHaveBeenCalled();
});
