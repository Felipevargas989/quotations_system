import { canalDeLaNota, canalDelCorreo } from 'src/aloha/canales';
import { cifrar, descifrar } from 'src/aloha/conector/cifrado';
import { mensajeDe, pagadoFuera, reservasDe } from 'src/aloha/conector/mcp';
import { loDelCobro, type ReservaDeAloha } from 'src/aloha/reservas.repository';
import { UserRole } from 'src/users/entities/user.entity';
import {
  filasDeCobro,
  medioCobrado,
  proximosCheckIn,
  type PagoRegistrado,
} from '../aloha/cobro';
import { CobrosService } from '../aloha/cobros.service';
import { cuadrar } from '../caja/cuadre';

// EL COBRO DE LAS CABAÑAS (doc 26 §7; Felipe, 16-12-2026).

const HOY = '2026-12-20';
const reserva = (r: Partial<ReservaDeAloha> = {}): ReservaDeAloha =>
  ({
    reserva_id: 'r1',
    codigo: 'VDSQ-001030',
    cabana: 'Cabaña para 4 Personas',
    numero: '7',
    huesped: 'Ana',
    correo: null,
    llegada: HOY,
    salida: '2026-12-21',
    estado: 'checked_in',
    total: 130000,
    pagado: 0,
    moneda: 'CLP',
    pagado_en_moneda: null,
    canal: 'direct',
    canal_fuente: 'aloha',
    pagado_antes: 0,
    cobro_cerrado_en: null,
    ...r,
  }) as ReservaDeAloha;
const pago = (p: Partial<PagoRegistrado> = {}): PagoRegistrado => ({
  id: 1,
  reserva_id: 'r1',
  monto: 130000,
  medio: 'debito',
  registrado_en: '2026-12-20T18:00:00Z',
  registrado_por_nombre: 'Rosa',
  turno_de_caja_id: 40,
  ...p,
});
const REGLAS = new Map([
  ['direct', 'recepcion' as const],
  ['airbnb', 'canal' as const],
]);
const estado = (r: Partial<ReservaDeAloha>, pagos: PagoRegistrado[] = []) =>
  filasDeCobro([reserva(r)], pagos, REGLAS, HOY, 40)[0];

describe('qué falta cobrar', () => {
  it('pendiente, parcial y pagada', () => {
    expect(estado({})).toMatchObject({ estado: 'pendiente', falta: 130000 });
    expect(estado({}, [pago({ monto: 50000 })])).toMatchObject({
      estado: 'parcial',
      falta: 80000,
    });
    expect(estado({}, [pago()])).toMatchObject({ estado: 'pagada', falta: 0 });
  });

  it('lo pagado antes de llegar no se cobra otra vez', () => {
    expect(estado({ pagado_antes: 65000 })).toMatchObject({
      estado: 'pendiente',
      falta: 65000,
    });
    expect(estado({ pagado_antes: 130000 }).estado).toBe('ya_pagada');
  });

  it('la que cobra el canal no se cobra aquí; sin regla, queda pendiente', () => {
    expect(estado({ canal: 'airbnb' }).estado).toBe('canal');
    expect(estado({ canal: 'booking_com' })).toMatchObject({
      estado: 'pendiente',
      quien: null,
    });
  });

  it('el canal cobró el alojamiento: lo que queda son extras de recepción', () => {
    // La 992 de Airbnb: $144.738 del canal y $30.000 de tinaja y tablita.
    const r = { canal: 'airbnb', total: 174738, pagado_antes: 144738 };
    expect(estado(r)).toMatchObject({ estado: 'pendiente', falta: 30000 });
    expect(estado(r, [pago({ monto: 30000 })])).toMatchObject({
      estado: 'pagada',
      falta: 0,
    });
    expect(estado({ ...r, pagado_antes: 174738 }).estado).toBe('ya_pagada');
    expect(estado({ ...r, moneda: 'USD' }).estado).toBe('canal');
  });

  it('en otra moneda los pesos se escriben, y con el pago queda cerrada', () => {
    const usd = { moneda: 'USD', total: 289 };
    expect(estado(usd)).toMatchObject({ estado: 'pendiente', falta: null });
    expect(
      estado({ ...usd, cobro_cerrado_en: 'x' }, [pago({ monto: 260000 })])
        .estado,
    ).toBe('pagada');
  });

  it('fuera: bloqueos de grupos, canceladas, las que no llegan y las de antes', () => {
    const fuera = [
      { total: 0 },
      { total: 1 },
      { estado: 'cancelled' },
      { estado: 'confirmed', llegada: '2026-12-21', salida: '2026-12-22' },
      { llegada: '2026-12-15' },
    ];
    for (const r of fuera) expect(estado(r)).toBeUndefined();
    expect(estado({ estado: 'confirmed' }).estado).toBe('pendiente');
  });

  it('la resuelta de otro día sale, salvo que su pago esté en la caja abierta', () => {
    const ayer = { llegada: '2026-12-19' };
    expect(estado(ayer, [pago()])).toBeDefined();
    expect(estado(ayer, [pago({ turno_de_caja_id: 39 })])).toBeUndefined();
  });

  it('el medio para la boleta, solo si fue uno', () => {
    expect(medioCobrado([pago(), pago()])).toBe('debito');
    expect(medioCobrado([pago(), pago({ medio: 'efectivo' })])).toBeNull();
    expect(medioCobrado([])).toBeNull();
  });
});

describe('los próximos check-in, solo para mirar', () => {
  const proximas = (rs: Partial<ReservaDeAloha>[]) =>
    proximosCheckIn(
      rs.map((r) => reserva({ estado: 'confirmed', ...r })),
      [],
      REGLAS,
      HOY,
      '2027-01-03',
    );

  it('desde mañana hasta el día 14, la que llega antes primero', () => {
    expect(
      proximas([
        { codigo: 'D', llegada: '2027-01-03' },
        { codigo: 'A', llegada: '2026-12-21' },
        { codigo: 'hoy', llegada: HOY },
        { codigo: 'lejos', llegada: '2027-01-04' },
      ]).map((r) => r.codigo),
    ).toEqual(['A', 'D']);
  });

  it('sin bloqueos de grupos, sin leer, canceladas ni las que ya están', () => {
    const llegada = '2026-12-22';
    expect(
      proximas([
        { llegada, total: 0 },
        { llegada, total: 1 },
        { llegada, estado: 'cancelled' },
        { llegada, estado: 'checked_in' },
      ]),
    ).toEqual([]);
  });

  it('cuánto falta; en otra moneda no se inventan los pesos', () => {
    const llegada = '2026-12-22';
    expect(
      proximas([{ llegada, total: 130000, pagado_antes: 65000 }])[0],
    ).toMatchObject({ estado: 'pendiente', falta: 65000 });
    expect(proximas([{ llegada, pagado_antes: 130000 }])[0].estado).toBe(
      'ya_pagada',
    );
    expect(
      proximas([{ llegada, total: 289, moneda: 'USD' }])[0].falta,
    ).toBeNull();
  });
});

describe('de dónde viene', () => {
  it('por el correo y por la nota', () => {
    expect(canalDelCorreo('x.1@guest.booking.com')).toBe('booking_com');
    expect(canalDelCorreo('x@m.expediapartnercentral.com')).toBe('expedia');
    expect(canalDelCorreo('x@gmail.com')).toBeNull();
    expect(canalDeLaNota('Reserva proveniente de OTA: Despegar')).toBe(
      'despegar',
    );
    expect(canalDeLaNota('llegan tarde')).toBeNull();
  });

  it('al leer: lo pagado antes del día y el canal, sin pisar el que ya hay', () => {
    const fila = {
      llegada: HOY,
      pagado: 65000,
      correo: 'a@guest.booking.com',
    };
    expect(loDelCobro(null, fila, '2026-12-19')).toEqual({
      pagado_antes: 65000,
      canal: 'booking_com',
      canal_fuente: 'correo',
    });
    const antes = { canal: 'direct', pagado_antes: 65000 };
    expect(loDelCobro(antes, fila, HOY)).toEqual({});
    // Aloha devolvió parte de lo pagado antes: ya no está pagado.
    expect(loDelCobro(antes, { ...fila, pagado: 0 }, HOY)).toEqual({
      pagado_antes: 0,
    });
  });

  it('la respuesta del conector, como JSON o como flujo de eventos', () => {
    const m = { jsonrpc: '2.0', id: 2, result: {} };
    expect(mensajeDe(JSON.stringify(m), 'application/json', 2)).toEqual(m);
    expect(
      mensajeDe(
        `event: message\ndata: ${JSON.stringify(m)}\n\n`,
        'text/event-stream',
        2,
      ),
    ).toEqual(m);
  });

  it('lo pagado fuera del mesón, sin el efectivo ni lo devuelto', () => {
    const p = (method: string, amount: number, dir = 'in') => ({
      direction: { value: dir },
      amount: { amount, currency: 'CLP' },
      method,
    });
    const [r] = reservasDe({
      items: [
        {
          id: 'r1',
          channel: { value: 'airbnb', label: 'Airbnb' },
          notes: { text: null },
          payments: [
            p('channel', 100000),
            p('bank_transfer', 20000),
            p('bank_transfer', 5000, 'out'),
            p('card', 9000),
          ],
        },
      ],
    });
    expect(r.canal).toBe('airbnb');
    expect(pagadoFuera(r, 'CLP')).toBe(115000);
    expect(pagadoFuera(r, 'USD')).toBe(0);
    // §7.5: la transferencia que ya suma por la caja no se cuenta aquí.
    expect(
      pagadoFuera(r, 'CLP', (id, x) => id === 'r1' && x.monto === 20000),
    ).toBe(95000);
  });

  it('el permiso se guarda cifrado', () => {
    const c = cifrar('permiso', 'secreto');
    expect(c).not.toContain('permiso');
    expect(descifrar(c, 'secreto')).toBe('permiso');
    expect(() => descifrar(c, 'otro')).toThrow();
  });
});

describe('registrar y quitar', () => {
  const armar = (r = reserva(), pagos: PagoRegistrado[] = []) => {
    const reservas = {
      una: jest.fn().mockResolvedValue(r),
      cambiar: jest.fn(),
    };
    const cobros = {
      pagos: jest.fn().mockResolvedValue(pagos),
      pago: jest.fn().mockResolvedValue(pagos[0] ?? null),
      reglas: jest.fn().mockResolvedValue(REGLAS),
      registrar: jest.fn().mockResolvedValue(true),
      quitar: jest.fn(),
    };
    const caja = {
      turnoAbierto: jest.fn().mockResolvedValue({ id: 40 }),
      turno: jest.fn().mockResolvedValue({ id: 39, revisado_en: 'x' }),
      cambiarTurno: jest.fn().mockResolvedValue(undefined),
    };
    const permisos = { delUsuario: jest.fn().mockResolvedValue(['boletas']) };
    const servicio = new CobrosService(
      reservas as never,
      cobros as never,
      caja as never,
      {} as never,
      permisos as never,
      { setContext: jest.fn(), info: jest.fn() } as never,
      { conectado: false } as never,
    );
    return { servicio, reservas, cobros, caja, permisos };
  };
  const user = {
    id: 'u1',
    company_id: 1,
    role: UserRole.RECEPCION,
    full_name: 'Rosa',
  } as never;
  const dto = {
    canal: 'direct',
    monto: 130000,
    medio: 'debito' as const,
    llave: 'k1',
  };

  it('entra a la caja abierta, con su medio y quién', async () => {
    const { servicio, cobros } = armar();
    await servicio.registrar(user, 'r1', dto);
    expect(cobros.registrar).toHaveBeenCalledWith(
      expect.objectContaining({
        pago_id: 'eventia:k1',
        monto: 130000,
        medio: 'debito',
        turno_de_caja_id: 40,
        registrado_por_nombre: 'Rosa',
      }),
    );
  });

  it('no: caja cerrada, de más, la cobra el canal, o ya pagada', async () => {
    const cerrada = armar();
    cerrada.caja.turnoAbierto.mockResolvedValue(null);
    await expect(cerrada.servicio.registrar(user, 'r1', dto)).rejects.toThrow(
      'cerrada',
    );
    await expect(
      armar().servicio.registrar(user, 'r1', { ...dto, monto: 130001 }),
    ).rejects.toThrow('más de lo que falta');
    await expect(
      armar().servicio.registrar(user, 'r1', { ...dto, canal: 'airbnb' }),
    ).rejects.toThrow('solo se cobran los extras');
    await expect(
      armar(reserva(), [pago()]).servicio.registrar(user, 'r1', dto),
    ).rejects.toThrow('ya figura pagada');
  });

  it('el extra de una del canal entra a la caja; sin saldo a la vista, queda resuelta', async () => {
    const extra = { ...dto, canal: 'airbnb', monto: 30000, extra: true };
    const conSaldo = armar(
      reserva({ canal: 'airbnb', total: 174738, pagado_antes: 144738 }),
    );
    await conSaldo.servicio.registrar(user, 'r1', extra);
    expect(conSaldo.cobros.registrar).toHaveBeenCalledTimes(1);
    expect(conSaldo.reservas.cambiar).toHaveBeenCalledWith(1, 'r1', {});
    await expect(
      conSaldo.servicio.registrar(user, 'r1', { ...extra, monto: 30001 }),
    ).rejects.toThrow('más de lo que falta');
    const sinSaldo = armar(reserva({ canal: 'airbnb' }));
    await sinSaldo.servicio.registrar(user, 'r1', extra);
    expect(sinSaldo.reservas.cambiar).toHaveBeenCalledWith(
      1,
      'r1',
      expect.objectContaining({ cobro_cerrado_por: 'Rosa' }),
    );
  });

  it('en dólares no acepta los dólares en la casilla de los pesos', async () => {
    const { servicio, cobros } = armar(
      reserva({ moneda: 'USD', total: 289, canal: 'booking_com' }),
    );
    const enUsd = { ...dto, canal: 'booking_com', monto: 289 };
    await expect(servicio.registrar(user, 'r1', enUsd)).rejects.toThrow();
    await servicio.registrar(user, 'r1', { ...enUsd, monto: 265000 });
    expect(cobros.registrar).toHaveBeenCalledTimes(1);
  });

  it('el canal elegido a mano queda anotado así', async () => {
    const { servicio, reservas } = armar(reserva({ canal: null }));
    await servicio.sinCobro(user, 'r1', 'airbnb');
    expect(reservas.cambiar).toHaveBeenCalledWith(
      1,
      'r1',
      expect.objectContaining({
        canal: 'airbnb',
        canal_fuente: 'manual',
        cobro_cerrado_por: 'Rosa',
      }),
    );
  });

  // Doc 26 §7.3: lo comprado en recepción no es de la reserva de Aloha.
  it('la ya pagada compra algo más, y quitarlo no la reabre', async () => {
    const compra = {
      nombre: 'Tour',
      cantidad: 1,
      precio: 25000,
      tarifario_id: null,
      aparte: true,
    };
    const { servicio, cobros, reservas } = armar(
      reserva({ canal: 'airbnb', pagado_antes: 130000 }),
      [pago({ monto: 25000, conceptos: [compra] })],
    );
    await servicio.registrar(user, 'r1', {
      ...dto,
      canal: 'airbnb',
      monto: 25000,
      conceptos: [{ nombre: 'Tour', monto: 25000, aparte: true }],
    });
    expect(cobros.registrar).toHaveBeenCalledWith(
      expect.objectContaining({ monto: 25000, conceptos: [compra] }),
    );
    expect(reservas.cambiar).toHaveBeenCalledWith(1, 'r1', {});
    reservas.cambiar.mockClear();
    await servicio.quitar(user, 1);
    expect(reservas.cambiar).not.toHaveBeenCalled();
  });

  it('la compra se suma a lo que falta, pero no lo esconde', async () => {
    const conceptos = [{ nombre: 'Tour', monto: 25000, aparte: true }];
    await armar().servicio.registrar(user, 'r1', {
      ...dto,
      monto: 155000,
      conceptos,
    });
    await expect(
      armar().servicio.registrar(user, 'r1', {
        ...dto,
        monto: 155001,
        conceptos,
      }),
    ).rejects.toThrow('más de lo que falta');
  });

  it('el mismo monto que ya entró solo desde Aloha no se anota dos veces (§7.5)', async () => {
    const deAloha = pago({
      monto: 50000,
      origen: 'aloha',
      registrado_en: new Date().toISOString(),
    });
    const { servicio, cobros } = armar(reserva(), [deAloha]);
    await expect(
      servicio.registrar(user, 'r1', { ...dto, monto: 50000 }),
    ).rejects.toThrow('ya entró solo desde Aloha');
    await servicio.registrar(user, 'r1', { ...dto, monto: 80000 });
    expect(cobros.registrar).toHaveBeenCalledTimes(1);
  });

  it('quitar de una caja cerrada: solo quien revisa los cierres', async () => {
    const viejo = [pago({ turno_de_caja_id: 39 })];
    const { servicio, cobros, permisos, caja } = armar(reserva(), viejo);
    await expect(servicio.quitar(user, 1)).rejects.toThrow('ya cerrada');
    permisos.delUsuario.mockResolvedValue(['caja_revision']);
    await servicio.quitar(user, 1);
    expect(cobros.quitar).toHaveBeenCalledWith(1, 1, 'Rosa');
    // Doc 19 §9.89: el cierre aprobado vuelve a revisión.
    expect(caja.cambiarTurno).toHaveBeenCalledWith(
      1,
      39,
      expect.objectContaining({ revisado_en: null }),
    );
  });
});

describe('las llegadas se traen de Aloha', () => {
  const api = (r: Record<string, unknown> = {}) => ({
    id: 'r9',
    code: 'VDSQ-001040',
    status: 'confirmed',
    start_date: '2026-12-20',
    end_date: '2026-12-21',
    currency: 'CLP',
    total_price: '130000.00',
    paid_amount: '0.00',
    balance_due: '130000.00',
    unit: { name: 'Cabaña', inventory: { label: '7' } },
    ...r,
  });
  const armar = (llegan: unknown[], guardadas: ReservaDeAloha[] = []) => {
    const reservas = {
      candidatas: jest.fn().mockResolvedValue(guardadas),
      guardar: jest.fn(),
    };
    const aloha = {
      conectado: true,
      llegadas: jest.fn().mockResolvedValue(llegan),
      reserva: jest.fn().mockResolvedValue(api({ id: 'r1' })),
    };
    const servicio = new CobrosService(
      reservas as never,
      {
        pagos: jest.fn().mockResolvedValue([]),
        reglas: jest.fn().mockResolvedValue(new Map()),
      } as never,
      { turnoAbierto: jest.fn().mockResolvedValue(null) } as never,
      { usaAloha: () => true, completar: jest.fn() } as never,
      {} as never,
      { setContext: jest.fn(), warn: jest.fn() } as never,
      aloha as never,
    );
    return { servicio, reservas, aloha };
  };
  const quien = { company_id: 1 } as never;
  beforeEach(() =>
    jest.useFakeTimers({ now: new Date('2026-12-20T15:00:00Z') }),
  );
  afterEach(() => jest.useRealTimers());

  it('la que llega sin pagar nada se guarda, y no se pregunta dos veces', async () => {
    const { servicio, reservas, aloha } = armar([api()]);
    await servicio.lista(quien);
    await servicio.lista(quien);
    expect(aloha.llegadas).toHaveBeenCalledTimes(1);
    expect(aloha.llegadas).toHaveBeenCalledWith('2026-12-16', '2027-01-03');
    expect(reservas.guardar).toHaveBeenCalledTimes(1);
  });

  it('la cancelada que Eventia no conocía no se guarda', async () => {
    const { servicio, reservas } = armar([api({ status: 'cancelled' })]);
    await servicio.lista(quien);
    expect(reservas.guardar).not.toHaveBeenCalled();
  });

  it('las próximas van aparte: no son cobros de hoy', async () => {
    const { servicio } = armar(
      [],
      [reserva({ estado: 'confirmed', llegada: '2026-12-25' })],
    );
    const lista = await servicio.lista(quien);
    expect(lista).toMatchObject({ hoy: '2026-12-20', reservas: [] });
    expect(lista.proximas.map((r) => r.codigo)).toEqual(['VDSQ-001030']);
  });

  it('la que cambió de fecha se lee de nuevo', async () => {
    const { servicio, reservas, aloha } = armar(
      [],
      [
        reserva({
          estado: 'confirmed',
          llegada: '2026-12-19',
          salida: '2026-12-21',
        }),
      ],
    );
    await servicio.lista(quien);
    expect(aloha.reserva).toHaveBeenCalledWith('r1');
    expect(reservas.guardar).toHaveBeenCalledTimes(1);
  });

  it('si Aloha no responde, la lista sale igual', async () => {
    const { servicio, aloha } = armar([]);
    aloha.llegadas.mockRejectedValue(new Error('caída'));
    await expect(servicio.lista(quien)).resolves.toMatchObject({
      usa_aloha: true,
    });
  });
});

describe('en el cuadre de la caja', () => {
  it('cada medio suma en lo suyo y en lo vendido', () => {
    const c = cuadrar(
      {
        fondo: 20000,
        declarado_efectivo: null,
        declarado_debito: null,
        declarado_credito: null,
        declarado_transferencia: null,
      } as never,
      [],
      [],
      [
        { medio: 'efectivo', monto: 10000 },
        { medio: 'debito', monto: 130000 },
        { medio: 'credito', monto: 50000 },
        { medio: 'transferencia', monto: 7000 },
      ],
    );
    expect(c.vendido).toBe(197000);
    expect(
      Object.fromEntries(c.lineas.map((l) => [l.medio, l.cabanas])),
    ).toEqual({
      efectivo: 10000,
      debito: 130000,
      credito: 50000,
      transferencia: 7000,
    });
  });
});
