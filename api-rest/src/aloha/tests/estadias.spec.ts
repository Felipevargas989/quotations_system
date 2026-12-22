import { EstadiasDeAlohaService } from '../estadias.service';

/**
 * DISPONIBILIDAD Y VALOR (doc 28 §20). Lo que no puede fallar: que nunca salga
 * un precio que Aloha no dio, ni el $0 de la tarifa de grupos.
 */
const UNIDADES = [
  { id: 'u6', name: 'Cabaña para 6 personas', max_occupancy: 6 },
  { id: 'u2', name: 'Cabaña para 2  Personas', max_occupancy: 2 },
  { id: 'u4', name: 'Cabaña para 4 personas', max_occupancy: 4 },
];
const tarifa = (o: object = {}, dia: object = {}) => ({
  rate_plan_id: 't1',
  name: 'Cabaña con desayuno',
  days: [{ date: '2027-01-05', price: '78000', currency: 'CLP', ...dia }],
  ...o,
});
const COTIZACION = {
  currency: 'CLP',
  total_with_tax: '156000.00',
  nightly: [
    { date: '2027-01-05', amount: '78000.00' },
    { date: '2027-01-06', amount: '78000.00' },
  ],
};

const armar = (
  o: { quedan?: Record<string, number>; tarifas?: object[]; cot?: object } = {},
) => {
  const quedan = o.quedan ?? { u2: 1, u4: 3, u6: 2 };
  const aloha = {
    conectado: true,
    tarifaDeGrupos: 'grupos',
    unidades: jest.fn().mockResolvedValue(UNIDADES),
    libres: jest.fn().mockResolvedValue(
      Object.entries(quedan).map(([unit_id, n]) => ({
        unit_id,
        available: n > 0,
        remaining_capacity: n,
      })),
    ),
    tarifas: jest.fn().mockResolvedValue(o.tarifas ?? [tarifa()]),
    cotizar: jest.fn().mockResolvedValue(o.cot ?? COTIZACION),
  };
  const servicio = new EstadiasDeAlohaService(
    aloha as never,
    { get: () => '1' } as never,
  );
  const ver = (personas = 2, llegada = '2027-01-05', salida = '2027-01-07') =>
    servicio.ver(1, llegada, salida, personas, '2026-12-22');
  return { servicio, aloha, ver };
};

it('da la cabaña que corresponde con el total de Aloha', async () => {
  const { ver, aloha } = armar();
  expect(await ver()).toMatchObject({
    noches: 2,
    cabanas: [
      {
        cabana: 'Cabaña para 2 Personas',
        libres: 1,
        opciones: [{ total: 156000 }],
      },
    ],
  });
  // La última noche, no el día de salida.
  expect(aloha.tarifas).toHaveBeenCalledWith('u2', '2027-01-05', '2027-01-06');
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

it('sin cabañas libres no pide precios', async () => {
  const { ver, aloha } = armar({ quedan: {} });
  expect(await ver()).toMatchObject({ cabanas: [] });
  expect(aloha.cotizar).not.toHaveBeenCalled();
});

it.each([
  ['la de grupos', tarifa({ rate_plan_id: 'grupos' })],
  ['una a $0', tarifa({}, { price: '0' })],
  ['una en otra moneda', tarifa({}, { currency: 'USD' })],
  ['una sin días', tarifa({ days: [] })],
])('nunca ofrece %s', async (_q, t) => {
  const { ver, aloha } = armar({ tarifas: [t] });
  expect(await ver()).toMatchObject({ cabanas: [{ opciones: [] }] });
  expect(aloha.cotizar).not.toHaveBeenCalled();
});

it('un total en $0 no se ofrece', async () => {
  const { ver } = armar({ cot: { ...COTIZACION, total_with_tax: '0' } });
  expect(await ver()).toMatchObject({ cabanas: [{ opciones: [] }] });
});

it('con menos noches que el mínimo dice el mínimo, sin precio', async () => {
  const { ver, aloha } = armar({ tarifas: [tarifa({}, { min_stay: 2 })] });
  expect(await ver(2, '2027-01-05', '2027-01-06')).toMatchObject({
    cabanas: [{ opciones: [{ minimo_de_noches: 2 }] }],
  });
  expect(aloha.cotizar).not.toHaveBeenCalled();
});

it.each([
  ['fecha pasada', 2, '2026-12-01', '2026-12-03'],
  ['salida antes', 2, '2027-01-05', '2027-01-05'],
  ['fecha que no existe', 2, '2027-02-30', '2027-03-02'],
  ['personas sin número', NaN, '2027-01-05', '2027-01-07'],
  ['no caben', 7, '2027-01-05', '2027-01-07'],
  ['muy larga', 2, '2027-01-05', '2027-03-07'],
])('%s: devuelve el problema', async (_q, personas, llegada, salida) => {
  const { ver, aloha } = armar();
  expect(await ver(personas, llegada, salida)).toHaveProperty('problema');
  expect(aloha.libres).not.toHaveBeenCalled();
});

it('otra empresa no ve las cabañas de esta', async () => {
  const { servicio, aloha } = armar();
  expect(
    await servicio.ver(51, '2027-01-05', '2027-01-07', 2, '2026-12-22'),
  ).toHaveProperty('problema');
  expect(aloha.unidades).not.toHaveBeenCalled();
});
