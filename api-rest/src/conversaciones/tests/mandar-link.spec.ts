import { ConversacionesService } from '../conversaciones.service';
import { avisoDeReserva } from '../reservas/avisos';
import type { ReservaDelChat } from '../reservas/reservas.repository';
import { USUARIO } from './piezas';

/**
 * RESERVAR Y MANDAR EL LINK (doc 28 §34), con un solo toque. Lo que no puede
 * fallar: que al cliente le llegue una vez, y que si algo queda a medias se
 * diga que la cabaña ya está tomada.
 */
const LINK = 'https://checkout.aloha.co/s/x';
const HECHA = {
  id: 3,
  estado: 'reservada',
  cabana: 'Cabaña para 4 personas',
  llegada: '2027-01-12',
  salida: '2027-01-15',
  total: 390000,
  nombre: 'Ana',
  vence_en: '2026-12-26T00:54:00Z',
  link_pago: null,
  link_monto: 130000,
} as unknown as ReservaDelChat;

const armar = (
  o: {
    reserva?: object;
    mensajes?: object[];
    motivo?: string;
    canal?: string;
  } = {},
) => {
  const r = { ...HECHA, ...o.reserva };
  const x = {
    exigir: jest
      .fn()
      .mockResolvedValue({ conversacion: {}, canal: { tipo: o.canal } }),
    reservas: {
      reservar: jest.fn(),
      delChat: jest.fn(() => Promise.resolve(r)),
    },
    pagos: {
      guardada: jest.fn(() => Promise.resolve({ ...r })),
      crearLink: jest.fn(() => {
        r.link_pago = LINK;
        return Promise.resolve();
      }),
    },
    repo: {
      mensajes: jest.fn().mockResolvedValue(o.mensajes ?? []),
      tomarSiEstaLibre: jest.fn(),
    },
    salida: { salir: jest.fn().mockResolvedValue(o.motivo ?? null) },
  };
  const servicio = Object.assign(
    Object.create(ConversacionesService.prototype) as object,
    x,
  ) as unknown as ConversacionesService;
  return { ...x, servicio };
};
const salio = (estado: string) => ({
  sentido: 'sale',
  estado,
  texto: `Paga aquí: ${LINK}`,
});

it('un toque reserva, crea el link y lo manda una vez', async () => {
  const x = armar();
  await x.servicio.reservar(7, USUARIO, 3);
  expect(x.reservas.reservar).toHaveBeenCalledWith(USUARIO, 7, 3, false, false);
  expect(x.pagos.crearLink).toHaveBeenCalledTimes(1);
  expect(x.salida.salir).toHaveBeenCalledTimes(1);
  expect((x.salida.salir.mock.calls[0] as unknown[])[2]).toContain(LINK);
});

it.each([
  ['enviado', 0],
  ['fallo', 1],
])('si el link ya está %s, sale %i veces más', async (estado, veces) => {
  const x = armar({
    reserva: { link_pago: LINK },
    mensajes: [salio(estado)],
  });
  await x.servicio.mandarLink(7, USUARIO, 3);
  expect(x.pagos.crearLink).not.toHaveBeenCalled();
  expect(x.salida.salir).toHaveBeenCalledTimes(veces);
});

it('si el mensaje no sale, dice que la cabaña quedó reservada', async () => {
  const x = armar({ motivo: 'Pasaron las 24 horas' });
  await expect(x.servicio.reservar(7, USUARIO, 3)).rejects.toThrow(
    /quedó reservada.*24 horas/,
  );
});

it('sin saber si quedó en Aloha, no manda nada', async () => {
  const x = armar({ reserva: { estado: 'por_revisar' } });
  await x.servicio.reservar(7, USUARIO, 3);
  expect(x.salida.salir).not.toHaveBeenCalled();
});

it('desde un ensayo, la reserva es simulada', async () => {
  const x = armar({ canal: 'prueba' });
  await x.servicio.reservar(7, USUARIO, 3);
  expect(x.reservas.reservar).toHaveBeenCalledWith(USUARIO, 7, 3, true, false);
  expect(x.pagos.crearLink).toHaveBeenCalledWith(USUARIO, 7, 3, true);
});

it('si vence hoy, el aviso dice solo la hora', () => {
  jest.useFakeTimers({ now: new Date('2026-12-26T00:10:00Z') });
  expect(avisoDeReserva({ ...HECHA, link_pago: LINK })).toContain(
    'Te la guardamos hasta las 21:54 de hoy.',
  );
  jest.useRealTimers();
});

it('en una sola noche no habla de pagar una noche', () => {
  const texto = avisoDeReserva({
    ...HECHA,
    salida: '2027-01-13',
    total: 130000,
    link_monto: 130000,
    link_pago: LINK,
  });
  expect(texto).toContain(
    `Para confirmarla, paga el total en este link: ${LINK}`,
  );
  expect(texto).not.toMatch(/una noche|al llegar/);
});

it('el aviso dice cuánto, cómo y hasta cuándo', () => {
  jest.useFakeTimers().setSystemTime(new Date('2026-12-24T15:00:00Z'));
  expect(avisoDeReserva({ ...HECHA, link_pago: LINK })).toBe(
    [
      'Listo, Ana: te guardamos la cabaña para 4 personas, del 12 al 15 de enero. Son $390.000 en total, con IVA.',
      `Para confirmarla, paga una noche ($130.000) en este link: ${LINK}`,
      'Te la guardamos hasta el viernes 25 de diciembre a las 21:54. Los $260.000 que faltan los pagas al llegar.',
      'Cuando pagues, la confirmación puede demorar hasta 30 minutos. Te avisamos por aquí apenas esté lista.',
    ].join('\n\n'),
  );
  jest.useRealTimers();
});
