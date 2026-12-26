import { RechazoDeAloha } from 'src/aloha/conector/mcp';
import { mockPinoLogger } from '../../testing/mocks';
import type { Mensaje } from '../conversaciones.repository';
import { nocheConDesayuno } from '../reservas/late-checkout';
import { LateCheckoutService } from '../reservas/late-checkout.service';
import { reservaParaBelia } from '../reservas/para-belia';
import { USUARIO } from './piezas';

/**
 * EL LATE CHECK-OUT POR LINK (doc 28 §79). Lo que no puede fallar: cobrar sin
 * que Recepción lo apruebe, sumar el cargo dos veces y cobrar otro monto.
 */
const LATE = {
  id: 5,
  estado: 'pedido',
  monto: 39000,
  cargo_en: null as string | null,
  link_pago: null as string | null,
  resuelto_por_nombre: null,
  cambio_en: new Date().toISOString(),
};
const RESERVA = {
  id: 3,
  estado: 'confirmada',
  aloha_reserva_id: 'b1' as string | null,
  unidad_id: 'u2',
  cabana: 'Cabaña para 2 Personas',
  tarifa: 'Cabaña con desayuno',
  nombre: 'Ana',
  llegada: '2099-01-05',
  salida: '2099-01-07',
  personas: 2,
  total: 156000,
  pagado: 78000,
  link_pago: 'https://pago.ejemplo/reserva',
};
const LINK = 'https://pago.ejemplo/late';
const CANAL = { id: 1, tipo: 'whatsapp' } as never;
const CHAT = { id: 7 } as never;
const visto = (texto: string) =>
  [{ id: 1, sentido: 'sale', estado: 'enviado', texto }] as Mensaje[];

const armar = (
  o: {
    reserva?: object | null;
    late?: object | null;
    alConfirmar?: (n: number) => Promise<unknown>;
    links?: object[];
    efecto?: string;
    calendario?: unknown;
    noSale?: string;
    mensajes?: object[];
    apagado?: boolean;
  } = {},
) => {
  let late: Record<string, unknown> | null =
    o.late === null ? null : { ...LATE, ...o.late };
  const r = o.reserva === null ? null : { ...RESERVA, ...o.reserva };
  let confirmadas = 0;
  const llamar = jest.fn((que: string, datos: Record<string, unknown>) => {
    void datos;
    if (que === 'get_payment_links')
      return Promise.resolve({
        items: [{ booking: { id: 'b1' }, links: o.links ?? [] }],
      });
    if (que === 'get_pricing_calendar') return Promise.resolve(o.calendario);
    if (que === 'confirm_action') {
      confirmadas++;
      return (
        o.alConfirmar?.(confirmadas) ??
        Promise.resolve({ result: { checkout_url: LINK } })
      );
    }
    return Promise.resolve({
      confirmation_id: 'c1',
      preview: {
        effects: [o.efecto ?? 'El importe ya incluye los impuestos.'],
      },
    });
  });
  const repo = {
    guardar: jest.fn(),
    anotarCargo: jest.fn(() => {
      late = { ...late, cargo_en: 'ya' };
      return Promise.resolve();
    }),
    pasar: jest.fn(
      (_e: number, _c: number, v: { estado: string }, cambios: object) => {
        if (late?.estado !== v.estado) return Promise.resolve(null);
        late = { ...late, ...cambios };
        return Promise.resolve(late);
      },
    ),
    porPagar: jest.fn(() =>
      Promise.resolve(
        late?.estado === 'por_pagar'
          ? [{ ...late, conversacion_id: 7, reserva: r }]
          : [],
      ),
    ),
  };
  const chats = {
    mensajes: jest.fn().mockResolvedValue(o.mensajes ?? []),
    anotar: jest.fn().mockResolvedValue(undefined),
    tomarSiEstaLibre: jest.fn(),
  };
  const salir = jest.fn().mockResolvedValue(o.noSale ?? null);
  const links = { anular: jest.fn().mockResolvedValue('cancelled') };
  const usar = (_e: number, f: (l: typeof llamar) => unknown) =>
    Promise.resolve(f(llamar));
  const antes = jest.fn().mockResolvedValue(undefined);
  const avisos = {
    alMoverse: antes as (e: number, r: string) => Promise<void>,
  };
  const servicio = new LateCheckoutService(
    repo as never,
    { guardada: () => Promise.resolve(r && { ...r, late }) } as never,
    chats as never,
    { salir } as never,
    {
      puedeReservar: !o.apagado,
      paraReservar: usar,
      conAloha: usar,
    } as never,
    links as never,
    { get: () => '1' } as never,
    mockPinoLogger() as never,
    avisos as never,
  );
  const alPagar = jest.fn();
  servicio.alPagar = alPagar;
  const hizo = (que: string) => llamar.mock.calls.filter(([q]) => q === que);
  return {
    servicio,
    repo,
    chats,
    salir,
    links,
    hizo,
    avisos,
    antes,
    alPagar,
    como: () => late?.estado,
  };
};

describe('lo que pide Bela', () => {
  it('la mitad de una noche, y no deja pedido sin que lo quiera', async () => {
    const { servicio } = armar({ late: null });
    expect(await servicio.ver(1, 7, false, [])).toEqual({
      valor: 39000,
      hasta: '18:00',
    });
  });

  it('con almuerzo, igual sobre la tarifa con desayuno', async () => {
    const plan = (label: string, amount: string) => ({
      rate_plan: { label },
      price: { amount, currency: 'CLP' },
    });
    const { servicio, hizo } = armar({
      late: null,
      reserva: { tarifa: 'Cabaña con desayuno y almuerzo', total: 199600 },
      calendario: {
        days: [
          {
            units: [
              {
                unit: { id: 'u2' },
                rate_plans: [
                  plan('Eventia · grupos', '0'),
                  plan('Cabaña con desayuno y almuerzo', '99800'),
                  plan('Cabaña con desayuno', '78000'),
                ],
              },
            ],
          },
        ],
      },
    });
    expect(await servicio.ver(1, 7, false, [])).toMatchObject({ valor: 39000 });
    expect(hizo('get_pricing_calendar')[0][1]).toMatchObject({
      from: '2099-01-06',
      unit_ids: ['u2'],
    });
    expect(nocheConDesayuno(null, 'u2')).toBeNull();
  });

  it('lo quiere: solo si ya vio el valor', async () => {
    const { servicio } = armar({ late: null });
    expect(await servicio.ver(1, 7, true, visto('Hola'))).toHaveProperty(
      'problema',
    );
    expect(await servicio.ver(1, 7, true, visto('Son $39.000'))).toMatchObject({
      pedido: { reserva_id: 3, monto: 39000 },
    });
  });

  it.each([
    ['sin reserva', { reserva: null }],
    ['sin confirmar', { reserva: { estado: 'reservada' }, late: null }],
    ['una estadía pasada', { reserva: { salida: '2020-01-01' }, late: null }],
    ['ya lo pidió', {}],
  ])('%s: no deja otro', async (_n, o) => {
    const { servicio } = armar(o);
    expect(await servicio.ver(1, 7, true, visto('$39.000'))).toHaveProperty(
      'problema',
    );
  });
});

describe('Recepción lo acepta', () => {
  it('suma el cargo, crea el link y lo manda', async () => {
    const { servicio, hizo, salir, como } = armar();
    await servicio.aceptar(USUARIO, CANAL, CHAT, 5);
    expect(hizo('prepare_add_charge')[0][1]).toEqual({
      booking_id: 'b1',
      description: 'Late check-out hasta las 18:00',
      amount: '39000',
    });
    expect(hizo('prepare_create_payment_link')[0][1]).toMatchObject({
      amount: '39000',
      amount_type: 'charge',
    });
    expect(como()).toBe('por_pagar');
    const texto = String((salir.mock.calls as unknown[][])[0][2]);
    expect(texto).toContain('$39.000');
    expect(texto).toContain(LINK);
  });

  it('dos a la vez: un solo cargo', async () => {
    const { servicio, hizo } = armar();
    await Promise.allSettled([
      servicio.aceptar(USUARIO, CANAL, CHAT, 5),
      servicio.aceptar(USUARIO, CANAL, CHAT, 5),
    ]);
    expect(hizo('prepare_add_charge')).toHaveLength(1);
  });

  it('falló el link: al reintentar no suma otro cargo', async () => {
    const { servicio, hizo, como } = armar({
      alConfirmar: (n) =>
        n === 2
          ? Promise.reject(new Error('caída'))
          : Promise.resolve({ result: { checkout_url: LINK } }),
    });
    await expect(servicio.aceptar(USUARIO, CANAL, CHAT, 5)).rejects.toThrow(
      'falta el link',
    );
    expect(como()).toBe('pedido');
    await servicio.aceptar(USUARIO, CANAL, CHAT, 5);
    expect(hizo('prepare_add_charge')).toHaveLength(1);
    expect(como()).toBe('por_pagar');
  });

  it('sin respuesta al confirmar el cargo: se revisa, no se repite', async () => {
    const { servicio, como, salir } = armar({
      alConfirmar: () => Promise.reject(new Error('timeout')),
    });
    await expect(servicio.aceptar(USUARIO, CANAL, CHAT, 5)).rejects.toThrow(
      'Mira en Aloha',
    );
    expect(como()).toBe('por_revisar');
    expect(salir).not.toHaveBeenCalled();
  });

  it('Aloha dijo que no: vuelve a quedar pedido', async () => {
    const { servicio, como } = armar({
      alConfirmar: () => Promise.reject(new RechazoDeAloha('no')),
    });
    await expect(servicio.aceptar(USUARIO, CANAL, CHAT, 5)).rejects.toThrow(
      'No se cobró nada',
    );
    expect(como()).toBe('pedido');
  });

  it('si el IVA va encima, no cobra', async () => {
    const { servicio, hizo } = armar({ efecto: 'Se suma el 19 %.' });
    await expect(servicio.aceptar(USUARIO, CANAL, CHAT, 5)).rejects.toThrow();
    expect(hizo('confirm_action')).toHaveLength(0);
  });

  it('el link no salió: repetir solo lo manda', async () => {
    const { servicio, hizo, salir } = armar({ noSale: 'pasaron 24 horas' });
    await expect(servicio.aceptar(USUARIO, CANAL, CHAT, 5)).rejects.toThrow(
      '24 horas',
    );
    salir.mockResolvedValue(null);
    await servicio.aceptar(USUARIO, CANAL, CHAT, 5);
    expect(salir).toHaveBeenCalledTimes(2);
    expect(hizo('confirm_action')).toHaveLength(2);
  });

  it('en un ensayo no toca Aloha', async () => {
    const { servicio, hizo, como, alPagar } = armar({
      reserva: { aloha_reserva_id: null },
    });
    await servicio.aceptar(USUARIO, CANAL, CHAT, 5);
    expect(hizo('confirm_action')).toHaveLength(0);
    await servicio.simularPago(1, 7);
    expect(como()).toBe('pagado');
    expect(alPagar).toHaveBeenCalledTimes(1);
  });

  it('apagado, no cobra', async () => {
    const { servicio, hizo } = armar({ apagado: true });
    await expect(servicio.aceptar(USUARIO, CANAL, CHAT, 5)).rejects.toThrow(
      'apagado',
    );
    expect(hizo('confirm_action')).toHaveLength(0);
  });
});

describe('no se puede, o ya no va', () => {
  it('le avisa; si el mensaje no sale, sigue pedido', async () => {
    const bien = armar();
    await bien.servicio.rechazar(USUARIO, CANAL, CHAT, 5);
    expect(bien.como()).toBe('rechazado');
    expect((bien.salir.mock.calls as unknown[][])[0][2]).toContain('20:00');

    const mal = armar({ noSale: 'no' });
    await expect(
      mal.servicio.rechazar(USUARIO, CANAL, CHAT, 5),
    ).rejects.toThrow();
    expect(mal.como()).toBe('pedido');
  });

  it('anular apaga el link y pide quitar el cargo', async () => {
    const { servicio, links, chats, como } = armar({
      late: { estado: 'por_pagar', link_pago: LINK },
    });
    await servicio.anular(USUARIO, 7, 5);
    expect(links.anular).toHaveBeenCalledWith(LINK);
    expect(como()).toBe('anulado');
    expect((chats.anotar.mock.calls as unknown[][])[0][2]).toContain(
      'quita en Aloha el cargo de $39.000',
    );
  });

  it('con un pago en camino no se anula', async () => {
    const { servicio, links, como } = armar({
      late: { estado: 'por_pagar', link_pago: LINK },
    });
    links.anular.mockResolvedValue('in_transit');
    await expect(servicio.anular(USUARIO, 7, 5)).rejects.toThrow('pago');
    expect(como()).toBe('por_pagar');
  });
});

describe('el pago', () => {
  const con = (value: string) => [
    { status: { value: 'completed' }, checkout_url: RESERVA.link_pago },
    { status: { value }, checkout_url: LINK },
  ];

  it('lo dice su link, no el de la reserva, y avisa una vez', async () => {
    const falta = armar({
      late: { estado: 'por_pagar', link_pago: LINK },
      links: con('active'),
    });
    await falta.servicio.revisar();
    expect(falta.como()).toBe('por_pagar');

    const pago = armar({
      late: { estado: 'por_pagar', link_pago: LINK },
      links: con('completed'),
    });
    await pago.avisos.alMoverse(1, 'b1');
    await pago.servicio.revisar();
    expect(pago.antes).toHaveBeenCalledWith(1, 'b1');
    expect(pago.como()).toBe('pagado');
    expect(pago.alPagar).toHaveBeenCalledTimes(1);
  });

  it('no se cuenta como abono de la estadía', () => {
    const r = {
      ...RESERVA,
      pagado: 117000,
      late: { ...LATE, estado: 'pagado' },
    } as never;
    expect(reservaParaBelia(r, true, '2099-01-01')?.datos).toMatchObject({
      pagado: 78000,
      falta_pagar: 78000,
      late_checkout: { valor: 39000 },
    });
  });
});
