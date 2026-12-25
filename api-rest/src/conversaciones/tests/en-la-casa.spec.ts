import {
  detallesDeReservas,
  type DetalleDeReserva,
} from 'src/aloha/conector/en-la-casa';
import { avisoDelRestaurante, tinajasDeHoy } from '../avisos/en-la-casa';
import type { Estadia, EventoDelDia } from '../avisos/textos';

/** Las tinajas y las comidas (doc 28 §56). Las notas son como las escribe
 *  recepción en Aloha. */
const HOY = '2026-12-26';
const estadia = (id: string, o: Partial<Estadia> = {}): Estadia => ({
  reserva_id: id,
  estado: 'checked_in',
  numero: id,
  huesped: `Huésped ${id}`,
  llegada: '2026-12-24',
  salida: '2026-12-27',
  noches: 3,
  adultos: 4,
  saldo: 0,
  moneda: 'CLP',
  ...o,
});
const detalle = (
  id: string,
  o: Partial<DetalleDeReserva> = {},
): DetalleDeReserva => ({
  id,
  tarifa: 'Cabaña con desayuno',
  ninos: 0,
  nota: null,
  cargos: [],
  ...o,
});
const evento = (o: Partial<EventoDelDia> = {}): EventoDelDia => ({
  quotation_number: 481,
  event_date: '2026-12-26T00:00:00+00:00',
  event_end_date: null,
  people_count: 169,
  children_count: 54,
  observations: null,
  clients: { name: 'Santo Tomás' },
  ...o,
});
const tinaja = (o: Partial<DetalleDeReserva>, e: Partial<Estadia> = {}) =>
  tinajasDeHoy([estadia('5', e)], [detalle('5', o)], [], HOY);

describe('las tinajas de hoy', () => {
  it.each([
    [
      'Pide uso de tinaja el 26-12 de 20 a 22 hrs + tablita',
      '20:00 a 22:00, con tabla',
    ],
    [
      'Pago de tablita mas tinaja de 7 a 9 pm hoy 26 de dic',
      '19:00 a 21:00, con tabla',
    ],
    ['Tinaja 26/12 a las 19:30', 'desde las 19:30'],
    ['Quiere tinaja', 'sin hora, hay que confirmarla, confirmar el día'],
    ['Tinaja para 2 a 4 personas, 26-12', 'sin hora, hay que confirmarla'],
  ])('%s', (nota, dice) => {
    expect(tinaja({ nota })).toEqual([`• Cabaña 5, Huésped 5: ${dice}`]);
  });

  it('la de otro día no sale', () => {
    expect(tinaja({ nota: 'Tinaja 25 de dic de 20 a 22' })).toEqual([]);
    expect(
      tinaja({ cargos: [{ que: 'Tinaja + tablita', dia: '2026-12-25' }] }),
    ).toEqual([]);
  });

  it('el cargo dice el día y la nota la hora', () => {
    expect(
      tinaja({
        nota: 'Pide factura.\ntinaja 21 a 23',
        cargos: [{ que: 'Tinaja + tablita', dia: HOY }],
      }),
    ).toEqual(['• Cabaña 5, Huésped 5: 21:00 a 23:00, con tabla']);
  });

  it('la de un evento sale de su cotización, en su día', () => {
    const con = (day: number) =>
      tinajasDeHoy(
        [],
        [],
        [
          evento({
            event_end_date: '2026-12-27',
            items: { fixed_services: [{ nombre: 'Tinaja 4 horas', day }] },
          }),
        ],
        HOY,
      );
    expect(con(1)).toEqual(['• Evento Santo Tomás: Tinaja 4 horas']);
    expect(con(0)).toHaveLength(1);
    expect(con(2)).toEqual([]);
  });

  it('sin poder leer no dice que no hay', () => {
    expect(tinajasDeHoy([estadia('5')], null, [], HOY)).toBeNull();
  });
});

describe('el aviso del restaurante', () => {
  const caja = (category: string, people: number, audience = 'adultos') => ({
    category,
    people,
    audience,
    day: 1,
  });
  const base = {
    dia: HOY,
    estadias: [
      estadia('1'),
      estadia('2', { salida: HOY }),
      estadia('3', { llegada: HOY, salida: '2026-12-28' }),
      estadia('4', { estado: 'cancelled' }),
      estadia('6'),
    ],
    detalles: [
      detalle('1', {
        ninos: 1,
        nota: 'Llega a las 7 \nEl desayuno será llevado a la cabaña',
      }),
      detalle('2', { tarifa: 'Cabaña con desayuno y almuerzo' }),
      detalle('3', { tarifa: 'Cabaña con desayuno y almuerzo' }),
      detalle('6', { tarifa: 'Eventia · grupos' }),
    ],
    eventos: [
      evento({
        items: {
          variable_services: [
            caja('Almuerzo', 115),
            caja('Almuerzo niños', 54, 'ninos'),
            caja('Servicios de Ingreso', 115),
          ],
        },
      }),
    ],
  };

  it('desayunan los que durmieron, y almuerza quien lo tiene en su tarifa', () => {
    const texto = avisoDelRestaurante(base);
    expect(texto).toContain('mañana sábado 26 de diciembre');
    // La 3 recién llega y la 6 es de un evento.
    expect(texto).toContain(
      '*Desayunos: 9*\n• Cabaña 1, Huésped 1: 5 (1 niño)\n• Cabaña 2, Huésped 2: 4',
    );
    expect(texto).toContain(
      '*Almuerzos: 173*\n• Cabaña 2, Huésped 2: 4\n• Evento Santo Tomás: 169 (54 niños)',
    );
    expect(texto).not.toContain('Ingreso');
    expect(texto).toMatch(
      /\*Notas\*\n• Cabaña 1, Huésped 1: El desayuno será llevado a la cabaña$/,
    );
  });

  it('el mismo almuerzo en dos cajas no cuenta doble', () => {
    expect(
      avisoDelRestaurante({
        ...base,
        estadias: [],
        eventos: [
          evento({
            people_count: 40,
            items: {
              variable_services: [caja('Almuerzo', 40), caja('Almuerzo', 40)],
            },
          }),
        ],
      }),
    ).toContain('*Almuerzos: 40*');
  });

  it('sin Aloha avisa que falta sumar las cabañas', () => {
    const texto = avisoDelRestaurante({ ...base, estadias: null });
    expect(texto).toContain('falta sumar');
    expect(
      avisoDelRestaurante({ ...base, detalles: null, eventos: [] }),
    ).toContain('Almuerzos de cabañas');
    expect(
      avisoDelRestaurante({ ...base, estadias: [], eventos: [] }),
    ).toContain('No hay desayunos ni almuerzos.');
  });
});

it('junta la reserva con sus cargos, sin el alojamiento', async () => {
  const llamar = jest.fn((h: string) =>
    Promise.resolve(
      h === 'get_bookings'
        ? {
            items: [
              { id: 'a', children: 0, rate_plan: null, notes: { text: 'x' } },
            ],
          }
        : {
            items: [
              {
                booking: { id: 'a' },
                items: [
                  { source: 'accommodation', label: 'Cabaña' },
                  {
                    source: 'manual',
                    label: 'Tinaja',
                    service_date: '2026-12-07',
                  },
                ],
              },
            ],
          },
    ),
  );
  expect(await detallesDeReservas(llamar as never, ['a'])).toEqual([
    {
      id: 'a',
      tarifa: null,
      ninos: 0,
      nota: 'x',
      cargos: [{ que: 'Tinaja', dia: '2026-12-07' }],
    },
  ]);
});
