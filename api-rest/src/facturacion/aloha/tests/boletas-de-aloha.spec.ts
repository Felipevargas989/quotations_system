import { reservaDelAviso } from 'src/aloha/aloha.service';
import {
  filaDeLaReserva,
  pagoVistoEn,
  type ReservaDeAloha,
} from 'src/aloha/reservas.repository';
import { UserRole, type User } from 'src/users/entities/user.entity';
import { BoletasDeAlohaService } from '../boletas-de-aloha.service';
import {
  cabanaCorta,
  conLoRegistrado,
  facturaDeLaReserva,
  filasPorBoletear,
  lineaDeLaReserva,
  porBoletearDe,
  problemaDelMonto,
  type BoleteadoDeLaReserva,
} from '../por-boletear';

/**
 * «POR BOLETEAR» DESDE ALOHA (doc 26 §4; Felipe, 30-11-2026).
 *
 * El caso de Felipe: una reserva de 300 abona 100, llega y se boletean 100;
 * al final paga los 200 restantes y aparece una línea por 200. Nunca se
 * boletea dos veces, y el monto nunca lo escribe nadie: sale de Aloha.
 */

const ID = '01a22cba-4f28-73ae-bc13-8cb3accfcd2a';
const HOY = '2026-12-19';

const reserva = (r: Partial<ReservaDeAloha> = {}): ReservaDeAloha => ({
  reserva_id: ID,
  codigo: 'VDSQ-000623',
  estado: 'checked_in',
  cabana: 'Cabaña para 2 Personas',
  numero: '4',
  huesped: 'Felipe',
  correo: 'felipe@valledelsolquillon.cl',
  llegada: '2026-12-19',
  salida: '2026-12-21',
  noches: 2,
  adultos: 2,
  total: 300,
  pagado: 100,
  saldo: 200,
  leida_en: '2026-12-19T15:00:00Z',
  pago_visto_en: '2026-12-19T15:00:00Z',
  boleteado_fuera: 0,
  moneda: 'CLP',
  pagado_en_moneda: null,
  ...r,
});

const boleteado = (monto: number, enCamino = false) =>
  new Map<string, BoleteadoDeLaReserva>([[ID, { monto, enCamino }]]);

describe('lo que trae la API de Aloha', () => {
  it('guarda pesos enteros, la cabaña con su número y el huésped', () => {
    expect(
      filaDeLaReserva({
        id: ID,
        code: 'VDSQ-000623',
        status: 'confirmed',
        start_date: '2026-12-18',
        end_date: '2026-12-20',
        nights: 2,
        adults: 2,
        total_price: '168000.00',
        paid_amount: '168000.00',
        balance_due: '0.00',
        unit: { name: 'Cabaña para 2  Personas', inventory: { label: '4' } },
        guest: {
          first_name: 'Felipe',
          last_name: null,
          email: 'Felipe@ValleDelSolQuillon.cl',
        },
      }),
    ).toMatchObject({
      codigo: 'VDSQ-000623',
      cabana: 'Cabaña para 2 Personas',
      numero: '4',
      huesped: 'Felipe',
      correo: 'felipe@valledelsolquillon.cl',
      total: 168000,
      pagado: 168000,
      saldo: 0,
    });
  });

  it('lee la reserva de un aviso de Hospitality y nada más', () => {
    const aviso = (data: unknown) =>
      JSON.stringify({ type: 'booking.payment_registered', data });
    expect(reservaDelAviso(aviso({ object: 'booking', id: ID }))).toBe(ID);
    expect(reservaDelAviso(aviso({ object: 'room', id: ID }))).toBeNull();
    expect(
      reservaDelAviso(aviso({ object: 'booking', id: '../../otra' })),
    ).toBeNull();
    expect(reservaDelAviso('no es json')).toBeNull();
  });
});

describe('cuándo se vio el pago', () => {
  const ahora = '2026-12-20T10:00:00Z';
  it('se marca ahora si lo pagado sube o es el primer pago', () => {
    expect(pagoVistoEn(null, 100, ahora)).toBe(ahora);
    expect(pagoVistoEn({ pagado: 100, pago_visto_en: 'x' }, 300, ahora)).toBe(
      ahora,
    );
  });
  it('se queda con la de antes si no subió, y sin pago no hay marca', () => {
    expect(pagoVistoEn({ pagado: 100, pago_visto_en: 'x' }, 100, ahora)).toBe(
      'x',
    );
    expect(pagoVistoEn(null, 0, ahora)).toBeNull();
  });
});

describe('qué aparece en «Por boletear»', () => {
  // Doc 26 §5.6 (Felipe, 02-12-2026): «el momento de hacer la boleta o
  // factura es cuando el cliente hace check-in».
  it('pagada y sin check-in, antes de su llegada, no aparece', () => {
    expect(
      filasPorBoletear(
        [reserva({ estado: 'confirmed', llegada: '2027-01-05' })],
        new Map(),
        HOY,
      ),
    ).toEqual([]);
    // El mismo día de la llegada sigue esperando el check-in.
    expect(
      filasPorBoletear(
        [reserva({ estado: 'confirmed', llegada: HOY })],
        new Map(),
        HOY,
      ),
    ).toEqual([]);
  });

  it('aparece apenas Aloha marca el check-in (A2)', () => {
    const [f] = filasPorBoletear([reserva()], new Map(), HOY);
    expect(f).toMatchObject({
      pagado: 100,
      boleteado: 0,
      por_boletear: 100,
      motivo: 'check_in',
    });
    const [salio] = filasPorBoletear(
      [reserva({ estado: 'checked_out' })],
      new Map(),
      HOY,
    );
    expect(salio.motivo).toBe('check_in');
  });

  it('el que no llegó (o sin check-in marcado) aparece al día siguiente de su llegada', () => {
    for (const estado of ['confirmed', 'no_show', 'cancelled']) {
      const [f] = filasPorBoletear(
        [reserva({ estado, llegada: '2026-12-18' })],
        new Map(),
        HOY,
      );
      expect(f).toMatchObject({
        motivo: 'sin_check_in',
        por_boletear: 100,
        atrasada: true,
      });
    }
  });

  it('lo boleteado antes del check-in no se duplica', () => {
    // Boleteado mientras aparecía «al pagar»: con el check-in no queda nada.
    expect(filasPorBoletear([reserva()], boleteado(100), HOY)).toEqual([]);
    expect(
      filasPorBoletear([reserva({ boleteado_fuera: 100 })], new Map(), HOY),
    ).toEqual([]);
  });

  it('con un documento en camino se ve aunque no haya llegado', () => {
    const [f] = filasPorBoletear(
      [reserva({ estado: 'confirmed', llegada: '2027-01-05' })],
      boleteado(100, true),
      HOY,
    );
    expect(f).toMatchObject({ en_camino: true, motivo: null });
  });

  it('una reserva sin nada pagado no aparece', () => {
    expect(filasPorBoletear([reserva({ pagado: 0 })], new Map(), HOY)).toEqual(
      [],
    );
  });

  it('lo pagado de $1 (cabañas de un grupo cobradas en el evento) no aparece', () => {
    expect(filasPorBoletear([reserva({ pagado: 1 })], new Map(), HOY)).toEqual(
      [],
    );
  });

  it('boleteados los 100, paga los 200 restantes: aparece solo la diferencia', () => {
    expect(filasPorBoletear([reserva()], boleteado(100), HOY)).toEqual([]);
    const [f] = filasPorBoletear(
      [reserva({ pagado: 300, saldo: 0, estado: 'checked_out' })],
      boleteado(100),
      HOY,
    );
    expect(f.por_boletear).toBe(200);
  });

  it('al día siguiente de la llegada, sin boletear, va en ámbar (A5)', () => {
    expect(filasPorBoletear([reserva()], new Map(), HOY)[0].atrasada).toBe(
      false,
    );
    expect(
      filasPorBoletear([reserva()], new Map(), '2026-12-20')[0].atrasada,
    ).toBe(true);
    // Sin fecha de llegada, cuenta el día en que se vio el pago.
    expect(
      filasPorBoletear(
        [reserva({ llegada: null, pago_visto_en: null })],
        new Map(),
        '2026-12-20',
      )[0].atrasada,
    ).toBe(true);
  });

  it('un pago revertido después de boletear sale en rojo para revisar', () => {
    const [f] = filasPorBoletear([reserva({ pagado: 0 })], boleteado(100), HOY);
    expect(f).toMatchObject({ revisar: true, por_boletear: 0 });
  });

  it('con una boleta en camino se ve, sin nada nuevo por boletear', () => {
    const [f] = filasPorBoletear([reserva()], boleteado(100, true), HOY);
    expect(f).toMatchObject({ en_camino: true, por_boletear: 0 });
  });
});

describe('el pago que registró recepción, sin sumarlo dos veces (§7.1)', () => {
  const pago = (monto: number, registrado_en = '2026-12-19T18:00:00Z') => ({
    reserva_id: ID,
    monto,
    registrado_en,
  });
  const por = (
    r: Partial<ReservaDeAloha>,
    montos: number[],
    ya = new Map<string, BoleteadoDeLaReserva>(),
  ) =>
    filasPorBoletear(
      [
        conLoRegistrado(
          reserva({ total: 130000, pagado: 0, pagado_antes: 0, ...r }),
          montos.map((m) => pago(m)),
        ),
      ],
      ya,
      HOY,
    )[0]?.por_boletear ?? 0;

  it('solo en Eventia, solo en Aloha o en los dos: una vez', () => {
    expect(por({}, [130000])).toBe(130000);
    expect(por({ pagado: 130000 }, [])).toBe(130000);
    expect(por({ pagado: 130000 }, [130000])).toBe(130000);
  });

  it('ya pedida, anotarla después en Aloha no la trae de vuelta', () => {
    expect(por({ pagado: 130000 }, [130000], boleteado(130000))).toBe(0);
  });

  it('parcial: el abono de antes más lo registrado', () => {
    const abono = { pagado: 65000, pagado_antes: 65000 };
    expect(por(abono, [30000])).toBe(95000);
    expect(por({ ...abono, pagado: 95000 }, [30000])).toBe(95000);
    expect(por(abono, [30000, 35000], boleteado(95000))).toBe(35000);
  });

  it('la 992 de Airbnb: $144.738 del canal y $30.000 de extras', () => {
    const r = { total: 174738, pagado: 144738, pagado_antes: 144738 };
    expect(por(r, [])).toBe(144738);
    expect(por(r, [30000])).toBe(174738);
    expect(por({ ...r, pagado: 174738 }, [30000])).toBe(174738);
    expect(por(r, [30000], boleteado(144738))).toBe(30000);
  });

  it('un pago solo en Aloha y otro solo en Eventia: el mayor, nunca de más', () => {
    expect(por({ pagado: 50000 }, [80000])).toBe(80000);
    expect(por({ pagado: 130000 }, [80000])).toBe(130000);
  });

  it('nunca pasa del total de la reserva', () => {
    expect(por({ pagado: 65000, pagado_antes: 65000 }, [130000])).toBe(130000);
  });

  it('sin check-in todavía no aparece', () => {
    expect(por({ estado: 'confirmed' }, [130000])).toBe(0);
  });

  it('en dólares sin abono, los pesos son los registrados', () => {
    const usd = { moneda: 'USD', total: 289, pagado: 0, pagado_en_moneda: 0 };
    expect(por(usd, [265000])).toBe(265000);
    const anotado = { ...usd, pagado: 289, pagado_en_moneda: 289 };
    expect(por(anotado, [265000])).toBe(265000);
    expect(por(anotado, [265000], boleteado(265000))).toBe(0);
  });

  it('en dólares con abono, los pesos los escribe quien emite', () => {
    const r = conLoRegistrado(
      reserva({
        moneda: 'USD',
        total: 289,
        pagado: 100,
        pagado_en_moneda: 100,
        pagado_antes: 100,
      }),
      [pago(180000)],
    );
    expect(filasPorBoletear([r], new Map(), HOY)[0]).toMatchObject({
      pide_monto: true,
      por_boletear: 0,
    });
  });
});

describe('la línea de la boleta', () => {
  it('dice la cabaña, la reserva y las fechas, con lo que falta boletear', () => {
    expect(lineaDeLaReserva(reserva(), 200)).toEqual({
      descripcion: 'Alojamiento Cabaña 4 · VDSQ-000623 · 19-12 al 21-12',
      cantidad: 1,
      precio: 200,
    });
    expect(
      cabanaCorta({ numero: null, cabana: 'Cabaña para 6 personas' }),
    ).toBe('Cabaña para 6 personas');
  });
});

describe('boletear una reserva', () => {
  const armar = (
    r: ReservaDeAloha | null,
    ya = { monto: 0, enCamino: false },
  ) => {
    const reservas = {
      una: jest.fn(() => Promise.resolve(r)),
      guardar: jest.fn(() => Promise.resolve()),
      boleteadoFuera: jest.fn(() => Promise.resolve()),
    };
    const cliente = {
      conectado: true,
      reserva: jest.fn(() => Promise.resolve({ id: ID })),
    };
    const boleteadoRepo = {
      deLasReservas: jest.fn(() => Promise.resolve(new Map([[ID, ya]]))),
    };
    const boletas = {
      emitirSolicitada: jest.fn(() =>
        Promise.resolve({
          documento: { id: 1, folio: 5, estado: 'emitido' },
          aviso: null,
        }),
      ),
    };
    const solicitudes = {
      solicitarBoletaDeAloha: jest.fn(() => Promise.resolve({ id: 9 })),
      solicitarFactura: jest.fn(() => Promise.resolve({ id: 10 })),
    };
    const facturas = {
      emitirPedida: jest.fn(() =>
        Promise.resolve({ id: 2, folio: 400, estado: 'emitido' }),
      ),
    };
    const logger = { setContext: jest.fn(), info: jest.fn(), warn: jest.fn() };
    const servicio = new BoletasDeAlohaService(
      reservas as never,
      cliente as never,
      boleteadoRepo as never,
      boletas as never,
      facturas as never,
      solicitudes as never,
      { turnoAbierto: jest.fn() } as never,
      logger as never,
    );
    return { servicio, reservas, cliente, boletas, solicitudes, facturas };
  };
  const usuario = (role: UserRole) =>
    ({ id: 'u', company_id: 1, role }) as unknown as User;
  const dto = { correo: 'Huesped@Correo.cl', medio_de_pago: 'debito' as const };

  it('§9.81: el contacto de la reserva sin correo es el teléfono de Aloha, leído en el momento; si Aloha falla, nulo', async () => {
    const { servicio, cliente, reservas } = armar(reserva({}));
    cliente.reserva.mockResolvedValueOnce({
      id: ID,
      guest: { email: null, phone: ' +56 9 9318 8569 ' },
    } as never);
    await expect(servicio.contacto(1, ID)).resolves.toEqual({
      telefono: '+56 9 9318 8569',
      correo: null,
    });
    expect(reservas.guardar).not.toHaveBeenCalled();
    cliente.reserva.mockResolvedValueOnce({
      id: ID,
      contact_phone: '+61424139724',
    } as never);
    await expect(servicio.contacto(1, ID)).resolves.toMatchObject({
      telefono: '+61424139724',
    });
    cliente.reserva.mockRejectedValueOnce(new Error('Aloha respondió 500'));
    await expect(servicio.contacto(1, ID)).resolves.toEqual({
      telefono: null,
      correo: null,
    });
  });

  it('§9.81: el contacto de una reserva de otra empresa no se lee', async () => {
    const { servicio, cliente } = armar(null);
    await expect(servicio.contacto(2, ID)).rejects.toThrow(
      'no está en Eventia',
    );
    expect(cliente.reserva).not.toHaveBeenCalled();
  });

  it('recepción manda la solicitud por lo pagado menos lo boleteado, leído de nuevo en Aloha', async () => {
    const { servicio, cliente, reservas, solicitudes, boletas } = armar(
      reserva({ pagado: 300 }),
      { monto: 100, enCamino: false },
    );
    await servicio.boletear(usuario(UserRole.RECEPCION), ID, dto);
    expect(cliente.reserva).toHaveBeenCalledWith(ID);
    expect(reservas.guardar).toHaveBeenCalled();
    expect(boletas.emitirSolicitada).not.toHaveBeenCalled();
    expect(solicitudes.solicitarBoletaDeAloha).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        correo: 'huesped@correo.cl',
        cabana: 'Cabaña 4',
        medioDePago: 'debito',
        alohaReservaId: ID,
        lineas: [expect.objectContaining({ precio: 200 })],
      }),
    );
  });

  it('el administrador emite directo', async () => {
    const { servicio, boletas, solicitudes } = armar(reserva());
    await servicio.boletear(usuario(UserRole.ADMINISTRADOR), ID, dto);
    expect(solicitudes.solicitarBoletaDeAloha).not.toHaveBeenCalled();
    expect(boletas.emitirSolicitada).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        lineas: [expect.objectContaining({ precio: 100 })],
      }),
    );
  });

  it('no boletea dos veces: con una boleta en camino o nada por boletear', async () => {
    const enCamino = armar(reserva(), { monto: 0, enCamino: true });
    await expect(
      enCamino.servicio.boletear(usuario(UserRole.RECEPCION), ID, dto),
    ).rejects.toThrow('en camino');
    const nada = armar(reserva(), { monto: 100, enCamino: false });
    await expect(
      nada.servicio.boletear(usuario(UserRole.RECEPCION), ID, dto),
    ).rejects.toThrow('nada por boletear');
  });

  it('un abono antes de llegar se boletea igual', async () => {
    const { servicio, solicitudes } = armar(reserva({ estado: 'confirmed' }));
    await servicio.boletear(usuario(UserRole.RECEPCION), ID, dto);
    expect(solicitudes.solicitarBoletaDeAloha).toHaveBeenCalled();
  });

  // Doc 26 §4.3 (14-12-2026): la VDSQ-000994 de Booking, US$126,36.
  describe('en dólares', () => {
    const usd = reserva({
      pagado: 126,
      moneda: 'USD',
      pagado_en_moneda: 126.36,
    });

    it('sin los pesos no sale, y nunca por el número en dólares', async () => {
      const { servicio, boletas } = armar(usd);
      const admin = usuario(UserRole.ADMINISTRADOR);
      await expect(servicio.boletear(admin, ID, dto)).rejects.toThrow(
        'otra moneda',
      );
      await expect(
        servicio.boletear(admin, ID, { ...dto, monto: 126 }),
      ).rejects.toThrow('muy poco');
      expect(boletas.emitirSolicitada).not.toHaveBeenCalled();
    });

    it('sale por los pesos cobrados, también la solicitud de recepción', async () => {
      const a = armar(usd);
      await a.servicio.boletear(usuario(UserRole.ADMINISTRADOR), ID, {
        ...dto,
        monto: 130000,
      });
      const linea = { lineas: [expect.objectContaining({ precio: 130000 })] };
      expect(a.boletas.emitirSolicitada).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining(linea),
      );
      const r = armar(usd);
      await r.servicio.boletear(usuario(UserRole.RECEPCION), ID, {
        ...dto,
        monto: 130000,
      });
      expect(r.solicitudes.solicitarBoletaDeAloha).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining(linea),
      );
    });

    it('con su documento emitido no sale otra vez', async () => {
      const { servicio } = armar(usd, { monto: 130000, enCamino: false });
      await expect(
        servicio.boletear(usuario(UserRole.ADMINISTRADOR), ID, {
          ...dto,
          monto: 130000,
        }),
      ).rejects.toThrow('nada por boletear');
    });

    it('«Ya está facturado» guarda los pesos escritos', async () => {
      const { servicio, reservas } = armar(usd);
      const admin = usuario(UserRole.ADMINISTRADOR);
      await expect(servicio.yaBoleteada(admin, ID)).rejects.toThrow(
        'otra moneda',
      );
      await servicio.yaBoleteada(admin, ID, 130000);
      expect(reservas.boleteadoFuera).toHaveBeenCalledWith(1, ID, 130000, null);
    });

    it('en una reserva en pesos, el monto escrito se ignora', async () => {
      const { servicio, boletas } = armar(reserva());
      await servicio.boletear(usuario(UserRole.ADMINISTRADOR), ID, {
        ...dto,
        monto: 999999,
      });
      expect(boletas.emitirSolicitada).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          lineas: [expect.objectContaining({ precio: 100 })],
        }),
      );
    });
  });

  // Doc 26 §4.1 (Felipe, 01-12-2026): «Emitir DTE», boleta o factura.
  const receptor = {
    rut: '76.123.456-7',
    razon_social: 'Comercial Los Robles SpA',
    giro: 'Comercio',
    direccion: 'Calle 1',
    comuna: 'Chillán',
  };

  it('la factura sin RUT ni razón social no sale', async () => {
    const { servicio } = armar(reserva());
    await expect(
      servicio.boletear(usuario(UserRole.RECEPCION), ID, {
        ...dto,
        tipo: 'factura',
      }),
    ).rejects.toThrow('RUT');
  });

  it('recepción solicita la factura con la marca de la reserva', async () => {
    const { servicio, solicitudes, boletas } = armar(reserva());
    await servicio.boletear(usuario(UserRole.RECEPCION), ID, {
      ...dto,
      tipo: 'factura',
      receptor,
    });
    expect(boletas.emitirSolicitada).not.toHaveBeenCalled();
    expect(solicitudes.solicitarFactura).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        tipo: 33,
        forma_de_pago: 1,
        medio_de_pago: 'debito',
        aloha_reserva_id: ID,
        receptor: expect.objectContaining({
          razon_social: 'Comercial Los Robles SpA',
          correo: 'huesped@correo.cl',
        }),
        lineas: [expect.objectContaining({ precio: 100 })],
      }),
    );
  });

  it('el administrador emite la factura directo', async () => {
    const { servicio, facturas, solicitudes } = armar(reserva());
    const r = await servicio.boletear(usuario(UserRole.ADMINISTRADOR), ID, {
      ...dto,
      tipo: 'factura',
      receptor,
    });
    expect(solicitudes.solicitarFactura).not.toHaveBeenCalled();
    expect(facturas.emitirPedida).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ aloha_reserva_id: ID, tipo: 33 }),
      null,
    );
    expect(r).toMatchObject({ factura: { folio: 400 } });
  });

  // Doc 26 §4.2: «Ya está boleteada».
  it('«Ya está boleteada» da por boleteado lo que falta, y nunca recepción', async () => {
    const { servicio, reservas } = armar(reserva({ pagado: 300 }), {
      monto: 100,
      enCamino: false,
    });
    await expect(
      servicio.yaBoleteada(usuario(UserRole.RECEPCION), ID),
    ).rejects.toThrow();
    const r = await servicio.yaBoleteada(usuario(UserRole.ADMINISTRADOR), ID);
    expect(r).toEqual({ boleteado_fuera: 200 });
    expect(reservas.boleteadoFuera).toHaveBeenCalledWith(1, ID, 200, null);
  });

  it('lo boleteado fuera se suma: si pagan más, queda solo la diferencia', async () => {
    const { servicio, solicitudes } = armar(
      reserva({ pagado: 500, boleteado_fuera: 300 }),
    );
    await servicio.boletear(usuario(UserRole.RECEPCION), ID, dto);
    expect(solicitudes.solicitarBoletaDeAloha).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        lineas: [expect.objectContaining({ precio: 200 })],
      }),
    );
    const [f] = filasPorBoletear(
      [reserva({ pagado: 300, boleteado_fuera: 300 })],
      new Map(),
      HOY,
    );
    expect(f).toBeUndefined();
  });

  it('una reserva que no está en Eventia no se boletea', async () => {
    const { servicio } = armar(null);
    await expect(
      servicio.boletear(usuario(UserRole.RECEPCION), ID, dto),
    ).rejects.toThrow('no está');
  });
});

describe('el redondeo de la factura', () => {
  it('con algo emitido, $1 de diferencia se da por cuadrado', () => {
    expect(porBoletearDe(119000, 118999)).toBe(0);
    expect(porBoletearDe(119000, 119001)).toBe(0);
    expect(porBoletearDe(119000, 100000)).toBe(19000);
  });

  it('una reserva de $1 sin nada emitido sigue apareciendo', () => {
    expect(porBoletearDe(1, 0)).toBe(1);
  });

  it('el $1 de más de una factura no pide revisar', () => {
    const [f] = filasPorBoletear(
      [reserva({ pagado: 119000 })],
      new Map([[ID, { monto: 119001, enCamino: false }]]),
      HOY,
    );
    expect(f).toBeUndefined();
  });

  it('la factura va al contado con la línea de la reserva', () => {
    const p = facturaDeLaReserva(reserva(), 100, {
      receptor: { rut: '1-9', razon_social: 'X', correo: null },
      correo: 'a@b.cl',
      medioDePago: 'efectivo',
    });
    expect(p).toMatchObject({
      tipo: 33,
      forma_de_pago: 1,
      receptor: { correo: 'a@b.cl' },
      lineas: [
        {
          descripcion: 'Alojamiento Cabaña 4 · VDSQ-000623 · 19-12 al 21-12',
          precio: 100,
        },
      ],
    });
  });
});

describe('la reserva en otra moneda (doc 26 §4.3)', () => {
  const usd = (r: Partial<ReservaDeAloha> = {}) =>
    reserva({ pagado: 126, moneda: 'USD', pagado_en_moneda: 126.36, ...r });
  const doc = (ultimo: string) =>
    new Map<string, BoleteadoDeLaReserva>([
      [ID, { monto: 130000, enCamino: false, ultimo }],
    ]);

  it('guarda la moneda que dice Aloha; sin moneda, pesos', () => {
    expect(
      filaDeLaReserva({ id: ID, currency: 'USD', paid_amount: '126.36' }),
    ).toMatchObject({ moneda: 'USD', pagado_en_moneda: 126.36, pagado: 126 });
    expect(
      filaDeLaReserva({ id: ID, currency: 'CLP', paid_amount: '130000' }),
    ).toMatchObject({ moneda: 'CLP', pagado_en_moneda: null, pagado: 130000 });
    expect(filaDeLaReserva({ id: ID })).toMatchObject({ moneda: 'CLP' });
  });

  it('aparece pidiendo el monto, sin pesos inventados', () => {
    expect(filasPorBoletear([usd()], new Map(), HOY)[0]).toMatchObject({
      pide_monto: true,
      por_boletear: 0,
      revisar: false,
      pagado_en_moneda: 126.36,
    });
    expect(filasPorBoletear([usd()], new Map(), '2026-12-20')[0].atrasada).toBe(
      true,
    );
  });

  it('con su documento sale de la lista, sin «Revisar»; otro pago la devuelve', () => {
    expect(filasPorBoletear([usd()], doc('2026-12-19T16:00:00Z'), HOY)).toEqual(
      [],
    );
    expect(
      filasPorBoletear(
        [usd({ pago_visto_en: '2026-12-20T10:00:00Z' })],
        doc('2026-12-19T16:00:00Z'),
        HOY,
      )[0].pide_monto,
    ).toBe(true);
    expect(
      filasPorBoletear(
        [
          usd({
            boleteado_fuera: 130000,
            boleteado_fuera_en: '2026-12-19T16:00:00Z',
          }),
        ],
        new Map(),
        HOY,
      ),
    ).toEqual([]);
  });

  it('si se revierte todo el pago después del documento, se revisa', () => {
    expect(
      filasPorBoletear(
        [usd({ pagado: 0 })],
        doc('2026-12-19T16:00:00Z'),
        HOY,
      )[0],
    ).toMatchObject({ revisar: true, pide_monto: false });
  });

  it('ataja un cero de más o de menos', () => {
    expect(problemaDelMonto(usd(), 130000, 0)).toBeNull();
    expect(problemaDelMonto(usd(), 13000, 0)).toMatch('muy poco');
    expect(problemaDelMonto(usd(), 1300000, 0)).toMatch('mucho');
    expect(problemaDelMonto(usd(), 13000, 130000)).toBeNull();
  });
});
