import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import type { PinoLogger } from 'nestjs-pino';
import { PERMISO_KEY } from 'src/auth/permiso.decorator';
import type { User } from 'src/users/entities/user.entity';
import { CajaController } from '../caja/caja.controller';
import { CorregirPagoDeCabanaDto, ValidarMedioDto } from '../caja/caja.dto';
import type {
  CajaRepository,
  MovimientoDeCaja,
  PagoDeAlohaDelTurno,
  TurnoDeCaja,
} from '../caja/caja.repository';
import { CajaService } from '../caja/caja.service';
import { CorreccionesDeMedioService } from '../caja/correcciones-de-medio.service';
import { documentoDelCierre } from '../caja/documento-del-cierre';
import { MovimientosDelCierreService } from '../caja/movimientos-del-cierre.service';
import { ValidacionDelCierreService } from '../caja/validacion-del-cierre.service';
import { partesDeLaVenta } from '../caja/venta-dividida';

// CAMILA VALIDA ANTES DE APROBAR (doc 19 §9.89), con los montos del cierre
// real del 26-12-2026: la caja informó 365.950 y Eventia esperaba 891.950.

const CAMILA = {
  id: 'u-camila',
  company_id: 1,
  full_name: 'Camila Carvajal',
} as unknown as User;

const TURNO: TurnoDeCaja = {
  id: 47,
  company_id: 1,
  caja: 'recepcion',
  abierta_por: null,
  abierta_por_nombre: 'Recepción',
  abierta_en: '2026-12-26T12:00:00Z',
  sencillo_inicial: 83950,
  cerrada_por_nombre: 'Recepción',
  cerrada_en: '2026-12-26T23:06:00Z',
  declarado_efectivo: 103950,
  declarado_debito: 40000,
  declarado_credito: 222000,
  declarado_transferencia: 0,
  comentario: null,
  revisado_por: null,
  revisado_por_nombre: null,
  revisado_en: null,
  nota_revision: null,
} as unknown as TurnoDeCaja;

const pago = (p: Partial<PagoDeAlohaDelTurno>) =>
  ({
    turno_de_caja_id: 47,
    codigo: 'X',
    huesped: 'Huésped',
    registrado_en: '2026-12-26T15:00:00Z',
    conceptos: null,
    ...p,
  }) as PagoDeAlohaDelTurno;

/** Una base de mentira que guarda, para ver el cuadre moverse. */
const armar = (inicial: Partial<TurnoDeCaja> = {}, aloha?: object) => {
  const base = {
    turno: { ...TURNO, ...inicial } as TurnoDeCaja,
    pagos: [
      pago({
        id: 3,
        reserva_id: 'r14',
        cabana: 'Cabaña 14',
        monto: 252000,
        medio: 'debito',
      }),
      pago({
        id: 4,
        reserva_id: 'r9',
        cabana: 'Cabaña 9',
        monto: 546000,
        medio: 'transferencia',
      }),
    ],
    solicitudes: [
      {
        id: 54,
        tipo: 39,
        estado: 'pendiente',
        total: 252000,
        medio_de_pago: 'debito',
        detalle: [],
        turno_de_caja_id: 47,
        created_at: '2026-12-26T15:00:00Z',
        solicitud_id: 54,
        aloha_reserva_id: 'r14',
      },
    ],
    movimientos: [] as MovimientoDeCaja[],
  };
  const r = {
    turno: jest.fn(() => Promise.resolve(base.turno)),
    turnoAnterior: jest.fn().mockResolvedValue(null),
    // Lo demás del turno: 10.000 en débito.
    documentos: jest.fn().mockResolvedValue([
      {
        id: 30,
        tipo: 39,
        folio: 1,
        estado: 'emitido',
        total: 10000,
        medio_de_pago: 'debito',
        detalle: [],
        turno_de_caja_id: 47,
        emitido_en: '2026-12-26T16:00:00Z',
      },
    ]),
    movimientos: jest.fn(() => Promise.resolve(base.movimientos)),
    movimientosQuitados: jest.fn().mockResolvedValue([]),
    correcciones: jest.fn().mockResolvedValue([]),
    pagosDeAloha: jest.fn(() => Promise.resolve(base.pagos)),
    cambiarMedio: jest.fn().mockResolvedValue({ medio_antes: 'debito' }),
    anotarCorreccion: jest.fn().mockResolvedValue(undefined),
    agregarMovimiento: jest.fn().mockResolvedValue(undefined),
    cambiarTurno: jest.fn((_c: number, _id: number, cambio: object) => {
      base.turno = { ...base.turno, ...cambio };
      return Promise.resolve();
    }),
    cambiarPago: jest.fn(
      (_c: number, _t: number, id: number, cambio: object) => {
        base.pagos = base.pagos.map((p) =>
          p.id === id ? { ...p, ...cambio } : p,
        );
        return Promise.resolve(true);
      },
    ),
  };
  const solicitudes = {
    delTurno: jest.fn(() => Promise.resolve(base.solicitudes)),
    cambiarMedio: jest.fn().mockResolvedValue({ medio_antes: 'debito' }),
  };
  const repo = r as unknown as CajaRepository;
  const caja = new CajaService(
    repo,
    { setContext: jest.fn() } as unknown as PinoLogger,
    {} as never,
    {} as never,
    solicitudes as never,
    undefined,
    undefined,
    aloha as never,
  );
  const medios = new CorreccionesDeMedioService(
    repo,
    caja,
    solicitudes as never,
  );
  return {
    base,
    r,
    solicitudes,
    caja,
    medios,
    movimientos: new MovimientosDelCierreService(repo, caja),
    s: new ValidacionDelCierreService(repo, caja, medios, aloha as never),
  };
};

type Cierre = Awaited<ReturnType<CajaService['cierre']>>;
const diferencias = (c: Cierre) =>
  Object.fromEntries(c.cuadre.lineas.map((l) => [l.medio, l.diferencia]));

const DIVIDIDO = {
  partes: [
    { medio: 'credito' as const, monto: 222000 },
    { medio: 'debito' as const, monto: 30000 },
  ],
};

describe('el caso del 26-12: la caja termina cuadrada (§9.89)', () => {
  it('se divide la Cabaña 14 y se valida la transferencia: solo queda el efectivo', async () => {
    const { s, caja, solicitudes, r } = armar();
    expect(diferencias(await caja.cierre(CAMILA, 47))).toEqual({
      efectivo: 20000,
      debito: 40000 - 262000,
      credito: 222000,
      transferencia: -546000,
    });
    const dividido = await s.corregirPago(CAMILA, 47, 3, DIVIDIDO);
    expect(diferencias(dividido)).toEqual({
      efectivo: 20000,
      debito: 0,
      credito: 0,
      transferencia: -546000,
    });
    // Quedó lo que decía antes, y la boleta siguió a la parte más grande.
    expect(dividido.pagos_de_aloha[0]).toMatchObject({
      medio: 'credito',
      partes: DIVIDIDO.partes,
      cambios: [
        { antes: [{ medio: 'debito', monto: 252000 }], por: 'Camila Carvajal' },
      ],
    });
    expect(solicitudes.cambiarMedio).toHaveBeenCalledWith(1, 47, 54, 'credito');
    const validado = await s.validar(CAMILA, 47, {
      medio: 'transferencia',
      monto: 546000,
      motivo: 'Comprobante del banco, Cabaña 9',
    });
    expect(diferencias(validado)).toEqual({
      efectivo: 20000,
      debito: 0,
      credito: 0,
      transferencia: 0,
    });
    // Lo informado no se tocó.
    const linea = validado.cuadre.lineas[3];
    expect(linea).toMatchObject({ declarado: 0, validado: 546000 });
    expect(validado.cuadre).toMatchObject({
      declarado: 365950,
      validado: 911950,
      diferencia: 20000,
    });
    for (const [, , cambio] of r.cambiarTurno.mock.calls)
      expect(Object.keys(cambio).join()).not.toContain('declarado');
  });
});

describe('validar un medio (§9.89)', () => {
  it('pide el motivo, vuelve a lo informado y lo mismo dos veces no se anota', async () => {
    const { s, base } = armar();
    const dto = { medio: 'debito' as const, monto: 45000, motivo: ' Voucher ' };
    await expect(
      s.validar(CAMILA, 47, { ...dto, motivo: '  ' }),
    ).rejects.toThrow('Falta el motivo');
    await s.validar(CAMILA, 47, dto);
    await s.validar(CAMILA, 47, dto);
    expect(base.turno.validaciones).toHaveLength(1);
    expect(base.turno.validaciones![0]).toMatchObject({
      motivo: 'Voucher',
      por: 'Camila Carvajal',
    });
    // Lo mismo que se informó: sin ajuste, y el historial queda.
    const c = await s.validar(CAMILA, 47, { medio: 'debito', monto: 40000 });
    expect(c.cuadre.lineas[1]).toMatchObject({
      validado: 40000,
      validacion: null,
    });
    expect(c.validaciones).toHaveLength(2);
  });

  it('con la caja abierta no; el efectivo no se valida', async () => {
    const { s } = armar({ cerrada_en: null });
    await expect(
      s.validar(CAMILA, 47, { medio: 'debito', monto: 1, motivo: 'x' }),
    ).rejects.toThrow(/sigue abierta/);
    const dto = plainToInstance(ValidarMedioDto, {
      medio: 'efectivo',
      monto: 1,
    });
    expect(validateSync(dto)).toHaveLength(1);
  });
});

describe('el pago de una cabaña (§9.89)', () => {
  it('las partes suman el pago, sin repetir medio, y es de este cierre', async () => {
    const { s, r } = armar();
    const con = (partes: { medio: 'debito' | 'credito'; monto: number }[]) =>
      s.corregirPago(CAMILA, 47, 3, { partes });
    await expect(con([{ medio: 'credito', monto: 222000 }])).rejects.toThrow(
      'Las partes suman $222.000 y el pago es de $252.000',
    );
    await expect(
      con([
        { medio: 'debito', monto: 126000 },
        { medio: 'debito', monto: 126000 },
      ]),
    ).rejects.toThrow('una sola vez');
    await expect(s.corregirPago(CAMILA, 47, 99, DIVIDIDO)).rejects.toThrow(
      'Ese pago no es de este cierre',
    );
    // Lo mismo que ya decía: nada que anotar.
    await con([{ medio: 'debito', monto: 252000 }]);
    expect(r.cambiarPago).not.toHaveBeenCalled();
  });

  it('valida cada parte de lo que llega de la pantalla', () => {
    const problemas = (partes: unknown) =>
      validateSync(plainToInstance(CorregirPagoDeCabanaDto, { partes })).length;
    expect(problemas(DIVIDIDO.partes)).toBe(0);
    expect(problemas([])).toBe(1);
    expect(problemas([{ medio: 'cheque', monto: 1 }])).toBe(1);
    expect(problemas([{ medio: 'debito', monto: 0 }])).toBe(1);
  });

  it('corregir la boleta de una cabaña ya no se queda callado', async () => {
    const { medios, solicitudes } = armar();
    await expect(
      medios.corregirMedioDeSolicitud(CAMILA, 47, 54, { medio: 'credito' }),
    ).rejects.toThrow(/en el pago de la cabaña/);
    expect(solicitudes.cambiarMedio).not.toHaveBeenCalled();
  });
});

describe('una venta con dos medios (§9.90)', () => {
  const EN_DOS = {
    medio: 'efectivo' as const,
    partes: [
      { medio: 'efectivo' as const, monto: 4000 },
      { medio: 'debito' as const, monto: 6000 },
    ],
  };

  it('cuenta por partes, la boleta sigue a la mayor y vuelve a uno solo', async () => {
    const { medios, r, base } = armar();
    const c = await medios.corregirMedio(CAMILA, 47, 30, EN_DOS);
    expect(diferencias(c)).toMatchObject({ efectivo: 16000, debito: -218000 });
    expect(c.cuadre.vendido).toBe(808000);
    expect(r.cambiarMedio).toHaveBeenLastCalledWith(1, 47, 30, 'debito');
    expect(c.documentos.find((d) => d.id === 30)).toMatchObject({
      partes: EN_DOS.partes,
      cambios: [{ antes: [{ medio: 'debito', monto: 10000 }] }],
    });
    // Lo mismo otra vez no se anota.
    await medios.corregirMedio(CAMILA, 47, 30, EN_DOS);
    expect(base.turno.ventas_divididas).toHaveLength(1);
    const uno = await medios.corregirMedio(CAMILA, 47, 30, { medio: 'debito' });
    expect(diferencias(uno)).toMatchObject({ efectivo: 20000 });
    expect(uno.documentos.find((d) => d.id === 30)?.partes).toBeNull();
    expect(base.turno.ventas_divididas).toHaveLength(2);
  });

  it('las partes suman la venta y la caja tiene que estar cerrada', async () => {
    const { medios, r } = armar();
    await expect(
      medios.corregirMedio(CAMILA, 47, 30, {
        ...EN_DOS,
        partes: [EN_DOS.partes[0], { medio: 'debito', monto: 1 }],
      }),
    ).rejects.toThrow(/Las partes suman/);
    await expect(
      armar({ cerrada_en: null }).medios.corregirMedio(CAMILA, 47, 30, EN_DOS),
    ).rejects.toThrow(/sigue abierta/);
    expect(r.cambiarMedio).not.toHaveBeenCalled();
  });

  it('dividida como solicitud, sigue dividida al emitirse; si el total cambió, entera', () => {
    const divididas = [
      {
        documento_id: null,
        solicitud_id: 9,
        partes: EN_DOS.partes,
        antes: [],
        por: null,
        en: '',
      },
    ];
    const d = { id: 80, total: 10000, de_solicitud: 9 };
    expect(partesDeLaVenta(divididas, d)).toEqual(EN_DOS.partes);
    expect(partesDeLaVenta(divididas, { ...d, total: 9000 })).toBeNull();
    // Otro documento con el mismo número que la solicitud no se confunde.
    expect(partesDeLaVenta(divididas, { id: 9, total: 10000 })).toBeNull();
  });

  it('cada documento dice qué se vendió y de qué pago de cabaña es', async () => {
    const { caja } = armar();
    const c = await caja.cierre(CAMILA, 47);
    expect(c.documentos.map((d) => d.pago_id)).toEqual([null, 3]);
    expect(
      documentoDelCierre(
        {
          id: 1,
          tipo: 39,
          folio: 1,
          estado: 'emitido',
          total: 1,
          medio_de_pago: 'debito',
          emitido_en: null,
          detalle: [
            { descripcion: 'Ticket diario', cantidad: 2 },
            { descripcion: 'Cabaña 4 · Tinaja', cantidad: 1 },
          ],
        },
        [],
        [],
      ).descripcion,
    ).toBe('2 × Ticket diario, Tinaja');
  });
});

describe('aprobar (§9.89)', () => {
  const cuadrada = { declarado_efectivo: 83950 };
  const cuadrar = async (x: ReturnType<typeof armar>) => {
    await x.s.corregirPago(CAMILA, 47, 3, DIVIDIDO);
    await x.s.validar(CAMILA, 47, {
      medio: 'transferencia',
      monto: 546000,
      motivo: 'Banco',
    });
  };

  it('«Aprobar» solo con todos los medios en cero', async () => {
    const x = armar(cuadrada);
    await expect(
      x.s.revisar(CAMILA, 47, { resultado: 'aprobada' }),
    ).rejects.toThrow(/no cuadra/);
    await cuadrar(x);
    await expect(
      x.s.revisar(CAMILA, 47, { resultado: 'con_diferencia', nota: 'x' }),
    ).rejects.toThrow('La caja cuadra: apruébala');
    const c = await x.s.revisar(CAMILA, 47, { resultado: 'aprobada' });
    expect(c).toMatchObject({
      estado: 'revisada',
      resultado: 'aprobada',
      revisado_por_nombre: 'Camila Carvajal',
    });
  });

  it('con diferencia u observada piden motivo; la observada sigue por resolver', async () => {
    const { s } = armar();
    for (const resultado of ['con_diferencia', 'observada'] as const)
      await expect(s.revisar(CAMILA, 47, { resultado })).rejects.toThrow(
        'Falta el motivo',
      );
    const observada = await s.revisar(CAMILA, 47, {
      resultado: 'observada',
      nota: 'Falta el voucher',
    });
    expect(observada).toMatchObject({ estado: 'observada', revisado_en: null });
    const c = await s.revisar(CAMILA, 47, {
      resultado: 'con_diferencia',
      nota: 'Sobran 20.000 sin explicar',
    });
    expect(c).toMatchObject({
      estado: 'revisada',
      resultado: 'con_diferencia',
    });
    expect(c.revisiones.map((v) => v.resultado)).toEqual([
      'observada',
      'con_diferencia',
    ]);
  });

  it('ajustar una aprobada la devuelve a «Por revisar», con su historial', async () => {
    const x = armar(cuadrada);
    await cuadrar(x);
    await x.s.revisar(CAMILA, 47, { resultado: 'aprobada' });
    const c = await x.movimientos.anotarEnElCierre(CAMILA, 47, {
      tipo: 'gasto',
      monto: 5000,
      motivo: 'Hielo',
    });
    expect(c.estado).toBe('por_revisar');
    expect(c.revisiones.map((v) => v.resultado)).toEqual([
      'aprobada',
      'reabierta',
    ]);
  });

  it('la pantalla de antes, sin decir el resultado, sigue revisando; abierta no', async () => {
    const { s } = armar();
    const c = await s.revisar(CAMILA, 47, {});
    expect(c.resultado).toBe('con_diferencia');
    await expect(
      armar({ cerrada_en: null }).s.revisar(CAMILA, 47, {}),
    ).rejects.toThrow('Solo se revisa una caja cerrada');
  });
});

describe('un pago de Aloha que cambió con la caja cerrada (doc 26 §7.5)', () => {
  const conUnoAnulado = () => {
    let espera = [
      {
        id: 3,
        turno_de_caja_id: 47,
        monto: 252000,
        medio: 'debito',
        anulacion: 'pendiente',
        motivo: null,
      },
    ];
    return {
      porDecidir: jest.fn(() => Promise.resolve(espera)),
      decidir: jest.fn((_u: User, _c: number, _p: number, suma: boolean) => {
        espera = [];
        return Promise.resolve(!suma);
      }),
    };
  };
  const REVISADA = {
    revisado_en: '2026-12-27T12:00:00Z',
    resultado: 'aprobada' as const,
  };

  it('no cambia el cierre solo, y no se aprueba sin decidirlo', async () => {
    const { s, caja } = armar({}, conUnoAnulado());
    const c = await caja.cierre(CAMILA, 47);
    expect(c.por_decidir).toEqual([
      expect.objectContaining({ id: 3, porque: 'anulado' }),
    ]);
    expect(diferencias(c).debito).toBe(40000 - 262000);
    await expect(
      s.revisar(CAMILA, 47, { resultado: 'con_diferencia', nota: 'x' }),
    ).rejects.toThrow('Falta decidir los pagos de Aloha');
    await s.revisar(CAMILA, 47, { resultado: 'observada', nota: 'x' });
  });

  it('decidido: si cambió la suma, lo aprobado vuelve a revisión', async () => {
    const quitado = armar(REVISADA, conUnoAnulado());
    const c = await quitado.s.decidirPago(CAMILA, 47, 3, false);
    expect(c.por_decidir).toEqual([]);
    expect(c.estado).toBe('por_revisar');
    const dejado = armar(REVISADA, conUnoAnulado());
    await dejado.s.decidirPago(CAMILA, 47, 3, true);
    expect(dejado.r.cambiarTurno).not.toHaveBeenCalled();
  });
});

it.each(['validar', 'corregirPago', 'decidirPago', 'revisar'])(
  'la puerta «%s» pide «Revisar cierres de caja»',
  (metodo) => {
    const h = (CajaController.prototype as unknown as Record<string, object>)[
      metodo
    ];
    expect(Reflect.getMetadata(PERMISO_KEY, h)).toEqual(['caja_revision']);
  },
);
