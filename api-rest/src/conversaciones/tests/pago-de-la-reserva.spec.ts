import type { User } from 'src/users/entities/user.entity';
import { mockPinoLogger } from '../../testing/mocks';
import { linksDe, unaNoche } from '../reservas/links';
import {
  PagoDeLaReservaService,
  PLAZO_CUMPLIDO,
} from '../reservas/pago-de-la-reserva.service';

/**
 * EL PAGO DE LA RESERVA (doc 28 §23). Lo que no puede fallar: soltar la cabaña
 * de alguien que pagó, y cobrar dos veces.
 */
const HORA = 3_600_000;
const FILA = {
  id: 3,
  conversacion_id: 7,
  estado: 'reservada',
  aloha_reserva_id: 'b1',
  cabana: 'Cabaña para 2 Personas',
  llegada: '2099-01-05',
  salida: '2099-01-07',
  total: 156000,
  vence_en: new Date(Date.now() - HORA).toISOString(),
  resuelta_en: new Date(Date.now() - 49 * HORA).toISOString(),
};
const USUARIO = { id: 'u1', company_id: 1, full_name: 'Equipo' } as User;
const con = (...links: object[]) => ({
  items: [{ booking: { id: 'b1' }, links }],
});
const LINK = {
  status: { value: 'active' },
  checkout_url: 'https://pago.ejemplo/x',
  amount: { amount: '78000', currency: 'CLP' },
};

const armar = (
  o: {
    fila?: object;
    aloha?: object;
    links?: unknown[];
    notas?: object[];
    confirma?: () => Promise<unknown>;
    apagado?: boolean;
    tomado?: boolean;
    sinConexion?: boolean;
    alAnular?: () => Promise<string>;
  } = {},
) => {
  const fila = { ...FILA, ...o.fila };
  const links = [...(o.links ?? [con()])];
  const llamar = jest.fn<Promise<unknown>, [string, object]>((que) => {
    if (que === 'get_payment_links')
      return Promise.resolve(links.length > 1 ? links.shift() : links[0]);
    if (que === 'confirm_action')
      return (
        o.confirma?.() ??
        Promise.resolve({ result: { checkout_url: LINK.checkout_url } })
      );
    return Promise.resolve({ confirmation_id: 'c1' });
  });
  const repo = {
    pedirLink: jest.fn().mockResolvedValue(o.tomado ? null : fila),
    guardarLink: jest.fn().mockResolvedValue(undefined),
    soltarLink: jest.fn().mockResolvedValue(undefined),
    enAloha: jest.fn().mockResolvedValue([fila]),
    chatDe: jest.fn().mockResolvedValue(7),
    delChat: jest.fn().mockResolvedValue(fila),
    pasar: jest.fn().mockResolvedValue(fila),
  };
  const chats = {
    anotar: jest.fn().mockResolvedValue(undefined),
    notas: jest.fn().mockResolvedValue(o.notas ?? []),
    cambiar: jest.fn().mockResolvedValue(undefined),
  };
  const aloha = {
    conectado: true,
    reserva: jest
      .fn()
      .mockResolvedValue({ status: 'pending', paid_amount: '0', ...o.aloha }),
  };
  const pagos = {
    anular: jest.fn(o.alAnular ?? (() => Promise.resolve('cancelled'))),
  };
  const usar = (_e: number, hacer: (l: typeof llamar) => unknown) =>
    Promise.resolve(o.sinConexion ? null : hacer(llamar));
  const avisos: { alMoverse?: (e: number, r: string) => Promise<void> } = {};
  const servicio = new PagoDeLaReservaService(
    repo as never,
    chats as never,
    {
      puedeReservar: !o.apagado,
      usaAloha: (e: number) => e === 1,
      paraReservar: usar,
      conAloha: usar,
    } as never,
    aloha as never,
    pagos as never,
    { get: () => '1' } as never,
    mockPinoLogger() as never,
    avisos as never,
  );
  const llamadas = (que: string) =>
    llamar.mock.calls.filter(([q]) => q === que);
  return { servicio, repo, chats, aloha, pagos, llamadas, avisos };
};

describe('el aviso de Aloha (§48)', () => {
  const PAGADA = { status: 'confirmed', paid_amount: '78000' };

  it('confirma al tiro, sin esperar el reloj', async () => {
    const { repo, avisos } = armar({ aloha: PAGADA });
    await avisos.alMoverse?.(1, 'b1');
    expect(repo.chatDe).toHaveBeenCalledWith(1, 'b1');
    expect(repo.enAloha).toHaveBeenCalledWith(1, 7);
    expect(repo.pasar).toHaveBeenCalledWith(1, 7, 3, 'reservada', {
      estado: 'confirmada',
      pagado: 78000,
    });
  });

  it('una que no nació en un chat no hace nada', async () => {
    const { repo, aloha, avisos } = armar({ aloha: PAGADA });
    repo.chatDe.mockResolvedValue(null);
    await avisos.alMoverse?.(1, 'otra');
    expect(aloha.reserva).not.toHaveBeenCalled();
  });

  it('si ya se estaba mirando, mira otra vez', async () => {
    const { servicio, aloha, avisos } = armar();
    await Promise.all([servicio.mirar(1, 7), avisos.alMoverse?.(1, 'b1')]);
    expect(aloha.reserva).toHaveBeenCalledTimes(2);
  });

  it('un error no llega a la puerta de Aloha', async () => {
    const { repo, avisos } = armar();
    repo.chatDe.mockRejectedValue(new Error('base caída'));
    await expect(avisos.alMoverse?.(1, 'b1')).resolves.toBeUndefined();
  });
});

describe('el link', () => {
  it('cobra una noche, justo lo que se le dijo', async () => {
    const { servicio, repo, llamadas } = armar();
    await servicio.crearLink(USUARIO, 7, 3);
    expect(llamadas('prepare_create_payment_link')[0][1]).toMatchObject({
      booking_id: 'b1',
      amount: '78000',
      currency: 'CLP',
      amount_type: 'charge',
      customer_paid_fee: false,
    });
    expect(repo.guardarLink).toHaveBeenCalledWith(1, 3, {
      link_pago: LINK.checkout_url,
      link_monto: 78000,
    });
  });

  it('si ya hay uno vigente, no crea otro', async () => {
    const { servicio, repo, llamadas } = armar({ links: [con(LINK)] });
    await servicio.crearLink(USUARIO, 7, 3);
    expect(llamadas('confirm_action')).toHaveLength(0);
    expect(repo.guardarLink).toHaveBeenCalled();
  });

  it('si la confirmación no trae la dirección, la lee', async () => {
    const { servicio, repo } = armar({
      links: [con(), con(LINK)],
      confirma: () => Promise.resolve({ result: { id: 'x' } }),
    });
    await servicio.crearLink(USUARIO, 7, 3);
    expect(repo.guardarLink).toHaveBeenCalled();
  });

  it('si Aloha no contesta, deja volver a intentar', async () => {
    const { servicio, repo } = armar({
      confirma: () => Promise.reject(new Error('timeout')),
    });
    await expect(servicio.crearLink(USUARIO, 7, 3)).rejects.toThrow('Intenta');
    expect(repo.soltarLink).toHaveBeenCalled();
    expect(repo.guardarLink).not.toHaveBeenCalled();
  });

  it.each([
    ['está apagado', { apagado: true }],
    ['otra persona lo está creando', { tomado: true }],
  ])('no llama a Aloha si %s', async (_q, o) => {
    const { servicio, llamadas } = armar(o);
    await expect(servicio.crearLink(USUARIO, 7, 3)).rejects.toThrow();
    expect(llamadas('prepare_create_payment_link')).toHaveLength(0);
  });
});

describe('se cumple el plazo', () => {
  it('sin pago avisa y devuelve el chat a la bandeja, pero no cancela', async () => {
    const { servicio, repo, chats, llamadas } = armar({ links: [con(LINK)] });
    await servicio.revisar();
    expect(chats.anotar).toHaveBeenCalledWith(
      7,
      1,
      PLAZO_CUMPLIDO,
      expect.anything(),
    );
    expect(chats.cambiar).toHaveBeenCalled();
    expect(repo.pasar).not.toHaveBeenCalled();
    expect(llamadas('confirm_action')).toHaveLength(0);
  });

  it.each([
    ['falta para el plazo', { fila: { vence_en: '2099-01-01T00:00:00Z' } }],
    ['no tiene plazo', { fila: { vence_en: null } }],
    ['ya avisó', { notas: [{ texto: PLAZO_CUMPLIDO }] }],
  ])('no avisa si %s', async (_q, o) => {
    const { servicio, chats } = armar(o);
    await servicio.revisar();
    expect(chats.cambiar).not.toHaveBeenCalled();
  });

  it.each([
    ['pagada', { paid_amount: '78000' }, 'confirmada', 78000],
    ['confirmada a mano', { status: 'confirmed' }, 'confirmada', 0],
    ['cancelada en Aloha', { status: 'cancelled' }, 'liberada', 0],
    [
      'cancelada con plata adentro',
      { status: 'cancelled', paid_amount: '78000' },
      'por_revisar',
      78000,
    ],
  ])('%s', async (_q, enAloha, estado, pagado) => {
    const { servicio, repo } = armar({ aloha: enAloha });
    await servicio.revisar();
    expect(repo.pasar).toHaveBeenCalledWith(1, 7, 3, 'reservada', {
      estado,
      pagado,
    });
  });

  it('al abrir el chat mira una vez por minuto, y solo su empresa', async () => {
    const { servicio, aloha } = armar({ aloha: { paid_amount: '78000' } });
    await servicio.mirar(2, 7);
    expect(aloha.reserva).not.toHaveBeenCalled();
    await servicio.mirar(1, 7);
    await servicio.mirar(1, 7);
    expect(aloha.reserva).toHaveBeenCalledTimes(1);
  });

  it('una soltada sin novedad no se toca de nuevo', async () => {
    const { servicio, repo } = armar({
      fila: { estado: 'liberada' },
      aloha: { status: 'cancelled' },
    });
    await servicio.revisar();
    expect(repo.pasar).not.toHaveBeenCalled();
  });
});

describe('lo que sabe BelIA', () => {
  const VIGENTE = { vence_en: '2099-01-01T00:00:00Z', tarifa: 'Con desayuno' };
  const leer = async (o: Parameters<typeof armar>[0]) =>
    JSON.stringify(await armar(o).servicio.paraBelia(1, 7));

  it('tomada: cuánto, hasta cuándo y el link', async () => {
    const r = await armar({
      fila: { ...VIGENTE, link_pago: LINK.checkout_url, link_monto: 78000 },
    }).servicio.paraBelia(1, 7);
    expect(r).toMatchObject({
      datos: {
        para_confirmar: 78000,
        como_pagar: LINK.checkout_url,
        si_ya_pago: expect.stringContaining('hasta 30 minutos') as string,
      },
      montos: [156000, 78000],
      enlaces: [LINK.checkout_url],
      hecha: true,
    });
  });

  it('confirmada: lo pagado sale de Aloha ahora', async () => {
    const r = await armar({
      fila: { ...VIGENTE, estado: 'confirmada', pagado: 0 },
      aloha: { status: 'confirmed', paid_amount: '78000' },
    }).servicio.paraBelia(1, 7);
    expect(r?.datos).toMatchObject({ pagado: 78000, falta_pagar: 78000 });
  });

  it.each([
    ['cumplido el plazo', {}],
    [
      'confirmada que cancelaron después',
      {
        fila: { ...VIGENTE, estado: 'confirmada' },
        aloha: { status: 'cancelled' },
      },
    ],
    ['por revisar', { fila: { ...VIGENTE, estado: 'por_revisar' } }],
  ])('no afirma nada y pasa el chat: %s', async (_q, o) => {
    expect(await leer(o)).toContain('pasa el chat');
  });

  it('si Aloha no contesta, tampoco', async () => {
    const { servicio, aloha } = armar({ fila: VIGENTE });
    aloha.reserva.mockRejectedValue(new Error('500'));
    expect(JSON.stringify(await servicio.paraBelia(1, 7))).toContain(
      'No digas en qué está',
    );
  });

  it('una estadía que ya pasó no se cuenta', async () => {
    expect(await leer({ fila: { ...VIGENTE, salida: '2020-01-02' } })).toBe(
      'null',
    );
  });

  it('la pantalla y BelIA a la vez miran Aloha una sola vez', async () => {
    const { servicio, aloha } = armar({ fila: VIGENTE });
    await Promise.all([servicio.mirar(1, 7), servicio.paraBelia(1, 7)]);
    expect(aloha.reserva).toHaveBeenCalledTimes(1);
  });
});

describe('liberar', () => {
  it('la cancela y lo comprueba en Aloha', async () => {
    const { servicio, repo, chats, aloha, pagos, llamadas } = armar({
      fila: { link_pago: LINK.checkout_url },
      links: [con(LINK)],
    });
    aloha.reserva
      .mockResolvedValueOnce({ status: 'pending', paid_amount: '0' })
      .mockResolvedValueOnce({ status: 'cancelled' });
    await servicio.liberar(USUARIO, 7, 3);
    expect(llamadas('prepare_change_booking_status')[0][1]).toEqual({
      booking_id: 'b1',
      status: 'cancelled',
    });
    expect(repo.pasar).toHaveBeenCalledWith(
      1,
      7,
      3,
      'reservada',
      expect.objectContaining({ estado: 'liberada' }),
    );
    expect(chats.anotar).toHaveBeenCalledWith(
      7,
      1,
      expect.stringContaining('quedó anulado'),
      expect.anything(),
    );
    expect(pagos.anular).toHaveBeenCalledTimes(1);
  });

  it('si el link no se pudo anular, la libera y lo dice', async () => {
    const { servicio, chats, aloha } = armar({
      fila: { link_pago: LINK.checkout_url },
      links: [con(LINK)],
      alAnular: () => Promise.reject(new Error('403')),
    });
    aloha.reserva
      .mockResolvedValueOnce({ status: 'pending', paid_amount: '0' })
      .mockResolvedValueOnce({ status: 'cancelled' });
    await servicio.liberar(USUARIO, 7, 3);
    expect(chats.anotar).toHaveBeenCalledWith(
      7,
      1,
      expect.stringContaining('anúlalo en Aloha'),
      expect.anything(),
    );
  });

  it.each([
    ['ya pagó', { aloha: { paid_amount: '78000' } }],
    [
      'lo pagaron justo al anular el link',
      { links: [con(LINK)], alAnular: () => Promise.resolve('completed') },
    ],
    ['el pago va en camino', { links: [con({ status: 'in_transit' })] }],
    ['el link está pagado', { links: [con({ status: 'completed' })] }],
    ['no se pueden leer los links', { links: [{ items: [] }] }],
    ['no hay conexión', { sinConexion: true }],
    ['está apagado', { apagado: true }],
    ['ya cambió', { fila: { estado: 'liberada' } }],
  ])('no la cancela si %s', async (_q, o) => {
    const { servicio, repo, llamadas } = armar(o);
    await expect(servicio.liberar(USUARIO, 7, 3)).rejects.toThrow();
    expect(llamadas('confirm_action')).toHaveLength(0);
    expect(repo.pasar).not.toHaveBeenCalled();
  });

  it('si Aloha no la dejó cancelada, no dice que se liberó', async () => {
    const { servicio, repo } = armar();
    await expect(servicio.liberar(USUARIO, 7, 3)).rejects.toThrow('Aloha');
    expect(repo.pasar).not.toHaveBeenCalled();
  });
});

it('una noche se redondea hacia arriba, y sin la reserva no se inventa', () => {
  expect(
    unaNoche({ total: 100000, llegada: '2027-01-01', salida: '2027-01-04' }),
  ).toBe(33334);
  expect(() => linksDe({ items: [] }, 'b1')).toThrow();
});

describe('la reserva simulada de un ensayo (§26)', () => {
  const SIMULADA = { aloha_reserva_id: null, link_monto: 78000 };

  it('su link no se pide a Aloha', async () => {
    const x = armar({ fila: SIMULADA });
    await x.servicio.crearLink(USUARIO, 7, 3, true);
    expect(x.llamadas('confirm_action')).toHaveLength(0);
    expect(x.repo.guardarLink).toHaveBeenCalledWith(1, 3, {
      link_pago: 'https://pago-simulado.invalid/3',
      link_monto: 78000,
    });
  });

  it('se paga y se suelta sin llamar a Aloha', async () => {
    const x = armar({ fila: SIMULADA });
    await x.servicio.simular(1, 7, 'pagar');
    expect(x.repo.pasar).toHaveBeenCalledWith(1, 7, 3, 'reservada', {
      estado: 'confirmada',
      pagado: 78000,
    });
    await x.servicio.liberar(USUARIO, 7, 3);
    expect(x.llamadas('confirm_action')).toHaveLength(0);
    expect(x.aloha.reserva).not.toHaveBeenCalled();
  });

  it('una de verdad no se puede dar por pagada así', async () => {
    const x = armar();
    await expect(x.servicio.simular(1, 7, 'pagar')).rejects.toThrow('simulada');
    expect(x.repo.pasar).not.toHaveBeenCalled();
  });
});
