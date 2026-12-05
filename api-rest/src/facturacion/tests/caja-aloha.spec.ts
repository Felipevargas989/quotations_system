import {
  cuadrar,
  repartirTarjetas,
  type DocumentoDelTurno,
  type TurnoParaCuadrar,
} from '../caja/cuadre';

// LOS PAGOS DE CABAÑAS EN LA CAJA (doc 26 §6, 05-12-2026). El caso de ese
// día: dos cabañas pagadas con tarjeta en recepción ($91.000 y $41.000)
// dejaban el cierre con una «sobra» de débito y crédito.

const TURNO: TurnoParaCuadrar = {
  sencillo_inicial: 20000,
  declarado_efectivo: null,
  declarado_debito: null,
  declarado_credito: null,
  declarado_transferencia: null,
};

const doc = (d: Partial<DocumentoDelTurno>): DocumentoDelTurno => ({
  id: 1,
  tipo: 39,
  folio: 45001,
  estado: 'emitido',
  total: 0,
  medio_de_pago: 'efectivo',
  emitido_en: '2026-12-05T13:00:00Z',
  detalle: [],
  ...d,
});

const linea = (c: ReturnType<typeof cuadrar>, medio: string) =>
  c.lineas.find((l) => l.medio === medio)!;

describe('repartir las tarjetas de Aloha (no distingue débito de crédito)', () => {
  it('sin crédito declarado, todo va a débito', () => {
    expect(repartirTarjetas(132000, 0, null)).toEqual({
      debito: 132000,
      credito: 0,
    });
  });

  it('el crédito declarado que Eventia no explica se llena primero', () => {
    expect(repartirTarjetas(132000, 10000, 51000)).toEqual({
      debito: 91000,
      credito: 41000,
    });
  });

  it('nunca reparte más de lo que entró por Aloha', () => {
    expect(repartirTarjetas(50000, 0, 999999)).toEqual({
      debito: 0,
      credito: 50000,
    });
  });

  it('si Eventia ya explica todo el crédito, va a débito', () => {
    expect(repartirTarjetas(30000, 80000, 50000)).toEqual({
      debito: 30000,
      credito: 0,
    });
  });
});

describe('el cuadre con pagos de Aloha', () => {
  it('el caso del 05-12: las tarjetas de cabañas cuadran débito y crédito', () => {
    const turno = {
      ...TURNO,
      declarado_efectivo: 20000,
      declarado_debito: 91000,
      declarado_credito: 41000,
      declarado_transferencia: 0,
    };
    const c = cuadrar(
      turno,
      [],
      [],
      [
        { monto: 91000, medio: 'tarjeta' },
        { monto: 41000, medio: 'tarjeta' },
      ],
    );
    expect(linea(c, 'debito').diferencia).toBe(0);
    expect(linea(c, 'credito').diferencia).toBe(0);
    expect(c.aloha).toMatchObject({ efectivo: 0, tarjetas: 132000 });
    expect(c.vendido).toBe(132000);
  });

  it('el efectivo de una cabaña entra al efectivo esperado', () => {
    const c = cuadrar(TURNO, [], [], [{ monto: 60000, medio: 'efectivo' }]);
    expect(linea(c, 'efectivo').esperado).toBe(80000);
  });

  it('la boleta de la cabaña no cuenta plata otra vez', () => {
    const boleta = doc({
      total: 91000,
      medio_de_pago: 'debito',
      aloha_reserva_id: 'bk_1',
    });
    const venta = doc({ id: 2, total: 5000, medio_de_pago: 'debito' });
    const c = cuadrar(
      TURNO,
      [boleta, venta],
      [],
      [{ monto: 91000, medio: 'tarjeta' }],
    );
    expect(linea(c, 'debito').vendido).toBe(96000);
    expect(linea(c, 'debito').documentos).toBe(1);
    expect(c.vendido).toBe(96000);
  });

  it('sin pagos de Aloha el cuadre queda igual que antes', () => {
    const c = cuadrar(TURNO, [doc({ total: 7000 })], []);
    expect(linea(c, 'efectivo').esperado).toBe(27000);
    expect(c.aloha).toMatchObject({ efectivo: 0, tarjetas: 0 });
  });
});
