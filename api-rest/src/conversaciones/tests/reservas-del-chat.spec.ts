import { RechazoDeAloha } from 'src/aloha/conector/mcp';
import type { User } from 'src/users/entities/user.entity';
import { mockPinoLogger } from '../../testing/mocks';
import type { Mensaje } from '../conversaciones.repository';
import { plazoDePago } from '../reservas/links';
import { ReservasDelChatService } from '../reservas/reservas-del-chat.service';

/**
 * LA RESERVA DESDE EL CHAT (doc 28 §22). Lo que no puede fallar: reservar dos
 * veces, a otro precio, a nombre de alguien inventado, o decir que no quedó
 * cuando no se sabe.
 */
const dice = (sentido: 'entra' | 'sale', texto: string) =>
  ({ sentido, texto, estado: 'recibido', adjuntos: [] }) as unknown as Mensaje;
const CHAT = [
  dice('sale', 'Con desayuno son $156.000 en total. ¿Quieres reservarla?'),
  dice(
    'entra',
    'Sí! Soy Ana Muñoz Prueba, 9 1111 2222, mi correo es ana@ejemplo.cl.',
  ),
];
const PEDIDO = {
  llegada: '2027-01-05',
  salida: '2027-01-07',
  personas: 2,
  con_almuerzo: false,
  nombre: 'Ana',
  apellido: 'Munoz',
  telefono: '911112222',
  correo: 'Ana@ejemplo.cl',
};
const VISTO = {
  llegada: '2027-01-05',
  salida: '2027-01-07',
  personas: 2,
  cabanas: [
    {
      unidad_id: 'u2',
      cabana: 'Cabaña para 2 Personas',
      opciones: [
        { tarifa_id: 'des', tarifa: 'Cabaña con desayuno', total: 156000 },
        {
          tarifa_id: 'alm',
          tarifa: 'Cabaña con desayuno y almuerzo',
          total: 199600,
        },
      ],
    },
  ],
};
const FILA = {
  id: 3,
  unidad_id: 'u2',
  cabana: 'Cabaña para 2 Personas',
  tarifa_id: 'des',
  tarifa: 'Cabaña con desayuno',
  llegada: '2027-01-05',
  salida: '2027-01-07',
  personas: 2,
  total: 156000,
  nombre: 'Ana',
  apellido: 'Munoz',
  telefono: '+56911112222',
  correo: 'ana@ejemplo.cl',
};
const USUARIO = { id: 'u1', company_id: 1, full_name: 'Equipo' } as User;
const VISTA = {
  confirmation_id: 'c1',
  preview: { changes: [{ field: 'total', to: '156.000 CLP' }] },
};

const armar = (
  o: {
    visto?: object;
    vista?: object;
    confirma?: () => Promise<unknown>;
    tomada?: boolean;
    apagado?: boolean;
    fichas?: object[];
  } = {},
) => {
  const llamar = jest.fn<Promise<unknown>, [string, object]>((que) =>
    que === 'confirm_action'
      ? (o.confirma?.() ?? Promise.resolve({ booking: { id: 'b1' } }))
      : Promise.resolve(
          que === 'list_guests'
            ? { items: o.fichas ?? [] }
            : (o.vista ?? VISTA),
        ),
  );
  const repo = {
    pasar: jest
      .fn()
      .mockResolvedValue(FILA)
      .mockResolvedValueOnce(o.tomada ? null : FILA),
  };
  const servicio = new ReservasDelChatService(
    repo as never,
    { ver: jest.fn().mockResolvedValue(o.visto ?? VISTO) } as never,
    {
      puedeReservar: !o.apagado,
      paraReservar: (_e: number, hacer: (l: typeof llamar) => unknown) =>
        hacer(llamar),
    } as never,
    { get: () => 'prop' } as never,
    mockPinoLogger() as never,
  );
  const quedo = () =>
    (
      repo.pasar.mock.calls.at(-1) as [number, number, number, string, object]
    )[4];
  const confirmo = () =>
    llamar.mock.calls.some(([q]) => q === 'confirm_action');
  return { servicio, repo, llamar, quedo, confirmo };
};

describe('preparar', () => {
  it('deja los datos del cliente y la tarifa que eligió', async () => {
    expect(await armar().servicio.preparar(1, PEDIDO, CHAT)).toEqual({
      datos: expect.objectContaining({
        tarifa_id: 'des',
        total: 156000,
        telefono: '+56911112222',
        correo: 'ana@ejemplo.cl',
      }) as unknown,
    });
  });

  it.each([
    ['un correo que no escribió', { correo: 'otra@ejemplo.cl' }, 'correo'],
    ['un correo a medias', { correo: 'na@ejemplo.cl' }, 'correo'],
    ['un teléfono que no escribió', { telefono: '933334444' }, 'teléfono'],
    ['sin apellido', { apellido: '' }, 'apellido'],
    ['un apellido inventado', { apellido: 'Rojas' }, 'apellido'],
    ['un total que no se le ha dicho', { con_almuerzo: true }, '199.600'],
  ])('no la deja lista con %s', async (_q, cambio, dice) => {
    const r = await armar().servicio.preparar(
      1,
      { ...PEDIDO, ...cambio },
      CHAT,
    );
    expect(r).toEqual({ problema: expect.stringContaining(dice) as string });
  });

  it('el teléfono de WhatsApp sirve sin pedirlo', async () => {
    const r = await armar().servicio.preparar(
      1,
      { ...PEDIDO, telefono: undefined },
      CHAT,
      '+56922223333',
    );
    expect(r).toMatchObject({ datos: { telefono: '+56922223333' } });
  });

  it('si Bela no copió el teléfono, vale el único que escribió', async () => {
    const r = await armar().servicio.preparar(
      1,
      { ...PEDIDO, telefono: undefined },
      CHAT,
    );
    expect(r).toMatchObject({ datos: { telefono: '+56911112222' } });
  });

  it('sin cabaña libre lo dice', async () => {
    const { servicio } = armar({ visto: { cabanas: [], aviso: 'No queda' } });
    expect(await servicio.preparar(1, PEDIDO, CHAT)).toEqual({
      problema: 'No queda',
    });
  });
});

describe('hasta cuándo se guarda sin pago', () => {
  // Martes 22 a las 20:00 en Chile.
  const AHORA = Date.parse('2026-12-22T23:00:00Z');

  it.each([
    ['Bela: 1 hora', null, '2026-12-23T00:00:00.000Z'],
    ['una persona: 3 horas', 'u1', '2026-12-23T02:00:00.000Z'],
  ])('%s', (_q, id, plazo) => {
    expect(plazoDePago({ id }, AHORA)).toBe(plazo);
  });

  it.each([
    ['24 horas, también si reserva Bela', null, '2027-01-05', 24],
    ['24 horas si la aprueba una persona', 'u1', '2027-01-05', 24],
    ['llega mañana: 3 horas', null, '2026-12-23', 3],
    ['llega pasado mañana: 3 horas', 'u1', '2026-12-24', 3],
  ])('por correo, %s', (_q, id, llegada, horas) => {
    expect(Date.parse(plazoDePago({ id }, AHORA, { llegada })) - AHORA).toBe(
      horas * 3_600_000,
    );
  });
});

describe('reservar', () => {
  it('la crea con lo aprobado y queda con plazo', async () => {
    const { servicio, llamar, quedo } = armar();
    await servicio.reservar(USUARIO, 7, 3);
    expect(llamar).toHaveBeenNthCalledWith(
      2,
      'prepare_create_booking',
      expect.objectContaining({
        unit_id: 'u2',
        rate_plan_id: 'des',
        start_date: '2027-01-05',
        contact_email: 'ana@ejemplo.cl',
        new_guest: expect.any(Object) as unknown,
      }),
    );
    expect(llamar).toHaveBeenLastCalledWith('confirm_action', {
      confirmation_id: 'c1',
    });
    expect(quedo()).toMatchObject({
      estado: 'reservada',
      aloha_reserva_id: 'b1',
      vence_en: expect.any(String) as string,
    });
  });

  it.each([
    ['está apagado', { apagado: true }],
    ['otra persona ya la tomó', { tomada: true }],
  ])('no llama a Aloha si %s', async (_q, o) => {
    const { servicio, llamar } = armar(o);
    await expect(servicio.reservar(USUARIO, 7, 3)).rejects.toThrow();
    expect(llamar).not.toHaveBeenCalled();
  });

  it.each([
    ['usa su ficha si ya vino', 'ANA Muñoz', 'ana@ejemplo.cl', true],
    ['no usa la de otro con el mismo correo', 'Luis', 'ana@ejemplo.cl', false],
    ['no usa la de otro correo', 'Ana', 'mariana@ejemplo.cl', false],
  ])('%s', async (_q, label, email, suya) => {
    const { servicio, llamar } = armar({
      fichas: [{ id: 'h1', label, email }],
    });
    await servicio.reservar(USUARIO, 7, 3);
    const pedido = llamar.mock.calls[1][1];
    expect('guest_id' in pedido).toBe(suya);
    expect('new_guest' in pedido).toBe(!suya);
  });

  it('si el valor cambió, no reserva y vence', async () => {
    const { servicio, confirmo, quedo } = armar({
      visto: {
        ...VISTO,
        cabanas: [
          {
            ...VISTO.cabanas[0],
            opciones: [{ ...VISTO.cabanas[0].opciones[0], total: 160000 }],
          },
        ],
      },
    });
    await expect(servicio.reservar(USUARIO, 7, 3)).rejects.toThrow('cambiaron');
    expect(confirmo()).toBe(false);
    expect(quedo()).toMatchObject({ estado: 'vencida' });
  });

  it('no confirma si la vista previa trae otro total', async () => {
    const { servicio, confirmo, quedo } = armar({
      vista: { ...VISTA, preview: { changes: [] } },
    });
    await expect(servicio.reservar(USUARIO, 7, 3)).rejects.toThrow();
    expect(confirmo()).toBe(false);
    expect(quedo()).toMatchObject({ estado: 'preparada' });
  });

  it.each([
    ['Aloha dice que no', new RechazoDeAloha('no'), 'preparada'],
    ['Aloha no contesta', new Error('timeout'), 'por_revisar'],
  ])('al confirmar, si %s', async (_q, error, estado) => {
    const { servicio, quedo } = armar({
      confirma: () => Promise.reject(error),
    });
    await expect(servicio.reservar(USUARIO, 7, 3)).rejects.toThrow();
    expect(quedo()).toMatchObject({ estado });
  });

  it('confirmada sin número, hay que mirarla en Aloha', async () => {
    const { servicio, quedo } = armar({
      confirma: () => Promise.resolve({ status: 'ok' }),
    });
    await servicio.reservar(USUARIO, 7, 3);
    expect(quedo()).toMatchObject({ estado: 'por_revisar' });
  });
});

// Ensayos (doc 28 §26): la conexión está prendida y aun así no se usa.
it('una simulada se revisa igual, pero nunca se crea en Aloha', async () => {
  const x = armar();
  await x.servicio.reservar(USUARIO, 7, 3, true);
  expect(x.llamar).not.toHaveBeenCalled();
  expect(x.quedo()).toMatchObject({ estado: 'reservada' });
  expect(x.quedo()).not.toHaveProperty('aloha_reserva_id');
});
