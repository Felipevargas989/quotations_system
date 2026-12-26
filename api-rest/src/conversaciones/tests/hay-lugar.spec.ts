import { mockPinoLogger } from '../../testing/mocks';
import {
  HayLugarService,
  lugarParaBelia,
} from '../cotizaciones/hay-lugar.service';

/** ¿HAY LUGAR? (doc 28 §52). El caso real: 15 personas del 5 al 7 de marzo,
 *  con Joker del 4 al 10 y ninguna cabaña libre. */
const GRUPO = {
  fecha: '2099-03-06',
  fecha_termino: '2099-03-08',
  personas: 15,
  alojan: true,
};
const JOKER = {
  id: 'a',
  numero: 873,
  cliente: 'Joker ',
  desde: '2099-03-04',
  hasta: '2099-03-10',
  exclusiva: false,
};
const armar = (
  cupo: (llegada: string) => number | null | Error,
  otros: (desde: string) => object[] = () => [],
) => {
  const cupoDelGrupo = jest.fn((_e: number, l: string) => {
    const c = cupo(l);
    return c instanceof Error ? Promise.reject(c) : Promise.resolve(c);
  });
  const servicio = new HayLugarService(
    {
      aceptadasEn: (_e: number, q: { event_date: string }) =>
        Promise.resolve(otros(q.event_date)),
    } as never,
    { cupoDelGrupo } as never,
    mockPinoLogger() as never,
  );
  return { servicio, cupoDelGrupo };
};

it('sin cabañas no hay lugar: ofrece otra fecha, nunca más cara, y no nombra a nadie', async () => {
  const { servicio } = armar(
    // Febrero está libre, pero es temporada alta: no se ofrece.
    (l) => (l === '2099-02-27' || l === '2099-04-24' ? 64 : 0),
    (d) => (d === GRUPO.fecha ? [JOKER] : []),
  );
  const l = await servicio.ver(1, GRUPO, true);
  expect(l.hay).toBe('no');
  expect(l.notas.join(' ')).toContain(
    'Joker (N° 873, 04-03-2099 al 10-03-2099)',
  );
  expect(l.otras_fechas).toHaveLength(1);
  expect(l.otras_fechas[0]).toContain('24 de abril');
  expect(JSON.stringify(lugarParaBelia(l))).not.toContain('Joker');
});

it('quedan, pero no para todos: tampoco', async () => {
  const l = await armar(() => 14).servicio.ver(1, GRUPO);
  expect(l).toMatchObject({ hay: 'no', otras_fechas: [] });
});

it('caben y no hay nadie más: sí', async () => {
  expect((await armar(() => 15).servicio.ver(1, GRUPO)).hay).toBe('si');
});

it('caben, pero hay otro evento: lo mira una persona', async () => {
  const { servicio } = armar(
    () => 64,
    () => [JOKER],
  );
  expect((await servicio.ver(1, GRUPO)).hay).toBe('revisar');
});

it('por el día no mira cabañas; con exclusividad de otro, no hay lugar', async () => {
  const dia = { ...GRUPO, fecha_termino: null, alojan: false };
  const libre = armar(() => 0);
  expect((await libre.servicio.ver(1, dia)).hay).toBe('si');
  expect(libre.cupoDelGrupo).not.toHaveBeenCalled();
  const { servicio } = armar(
    () => 0,
    () => [{ ...JOKER, exclusiva: true }],
  );
  expect((await servicio.ver(1, dia)).hay).toBe('no');
  // Si se alojan, un día exclusivo de otro lo decide una persona (§82).
  const conCabanas = armar(
    () => 64,
    () => [{ ...JOKER, exclusiva: true }],
  );
  expect((await conCabanas.servicio.ver(1, GRUPO)).hay).toBe('revisar');
});

it.each([[null], [new Error('caído')]])(
  'si Aloha no dice (%s), no afirma: lo mira una persona',
  async (c) => {
    const l = await armar(() => c).servicio.ver(1, GRUPO);
    expect(l.hay).toBe('revisar');
    expect(l.notas.join()).toContain('mira si quedan');
  },
);
