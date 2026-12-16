import type { PinoLogger } from 'nestjs-pino';
import type { User } from 'src/users/entities/user.entity';
import type {
  CajaRepository,
  MovimientoDeCaja,
  ParteDePago,
  TurnoDeCaja,
} from '../caja/caja.repository';
import { CajaService } from '../caja/caja.service';
import { cuadrar } from '../caja/cuadre';
import { MovimientosDelCierreService } from '../caja/movimientos-del-cierre.service';

// LO QUE RECEPCIÓN NO SUPO, CON LA CAJA YA CERRADA (doc 19 §9.86). El caso
// real del 15-12-2026: recepción declaró $501.300 en débito y un evento de
// $348.800 se pagó con su máquina sin que lo supiera.

const CAMILA = {
  id: 'u-camila',
  company_id: 1,
  full_name: 'Camila Carvajal',
} as unknown as User;
const GRUPO = '2256901d-4512-45ab-ab71-99f1de70379b';

const TURNO = {
  id: 38,
  company_id: 1,
  caja: 'recepcion',
  abierta_por_nombre: 'Recepción',
  abierta_en: '2026-12-15T11:16:58Z',
  sencillo_inicial: 15210,
  cerrada_por_nombre: 'Recepción',
  // 21:07 del 15 en Chile: en UTC ya es el 16.
  cerrada_en: '2026-12-16T00:07:54Z',
  declarado_efectivo: 1950,
  declarado_debito: 501300,
  declarado_credito: 0,
  declarado_transferencia: 0,
} as TurnoDeCaja;

const mov = (m: Partial<MovimientoDeCaja>): MovimientoDeCaja => ({
  id: 1,
  turno_id: 38,
  tipo: 'gasto',
  monto: 15000,
  motivo: 'pago de taxi',
  creado_por_nombre: 'Recepción',
  created_at: '2026-12-15T14:25:41Z',
  ...m,
});
const parte = (p: Partial<ParteDePago>): ParteDePago => ({
  pago_grupo: GRUPO,
  monto: 348800,
  medio: 'Tarjeta',
  creado_en: '2026-12-15T22:32:24Z',
  numero: 798,
  cliente: 'Club de Adulto Mayor',
  ...p,
});

const armar = () => {
  const r = {
    turno: jest.fn().mockResolvedValue(TURNO),
    turnoAnterior: jest.fn().mockResolvedValue(null),
    documentos: jest.fn().mockResolvedValue([]),
    movimientos: jest.fn().mockResolvedValue([mov({})]),
    movimientosQuitados: jest.fn().mockResolvedValue([]),
    correcciones: jest.fn().mockResolvedValue([]),
    pagosDeAloha: jest.fn().mockResolvedValue([]),
    agregarMovimiento: jest.fn().mockResolvedValue(undefined),
    cambiarMovimiento: jest.fn().mockResolvedValue(true),
    pagosDeEventos: jest.fn().mockResolvedValue([parte({})]),
    pagosEnCaja: jest.fn().mockResolvedValue(new Set()),
  };
  const logger = { setContext: jest.fn() } as unknown as PinoLogger;
  return {
    r,
    s: new MovimientosDelCierreService(
      r as unknown as CajaRepository,
      new CajaService(
        r as unknown as CajaRepository,
        logger,
        {} as never,
        {} as never,
      ),
    ),
  };
};

describe('el cuadre con ingresos de cada medio (§9.86)', () => {
  it('el ingreso con débito suma al débito, no al efectivo ni a lo vendido', () => {
    const sin = cuadrar(TURNO, [], [mov({})]);
    const con = cuadrar(
      TURNO,
      [],
      [mov({}), mov({ tipo: 'ingreso', monto: 348800, medio: 'debito' })],
    );
    const de = (c: typeof con, medio: string) =>
      c.lineas.find((l) => l.medio === medio)!;
    expect(de(sin, 'debito').diferencia).toBe(501300);
    expect(de(con, 'debito').diferencia).toBe(501300 - 348800);
    expect(de(con, 'efectivo')).toEqual(de(sin, 'efectivo'));
    expect(con.vendido).toBe(0);
    expect(con.diferencia).toBe(sin.diferencia! - 348800);
  });

  it('el ingreso sin medio (los de antes) sigue siendo efectivo', () => {
    const c = cuadrar(TURNO, [], [mov({ tipo: 'ingreso', monto: 1000 })]);
    expect(c.lineas[0].esperado).toBe(16210);
  });
});

describe('anotar, corregir y quitar con la caja cerrada (§9.86)', () => {
  it('anota con quién y la marca; un gasto va siempre en efectivo', async () => {
    const { r, s } = armar();
    await s.anotarEnElCierre(CAMILA, 38, {
      tipo: 'gasto',
      monto: 5000,
      motivo: ' Hielo ',
      medio: 'debito',
    });
    expect(r.agregarMovimiento).toHaveBeenCalledWith(
      expect.objectContaining({
        turno_id: 38,
        tipo: 'gasto',
        motivo: 'Hielo',
        medio: 'efectivo',
        creado_por_nombre: 'Camila Carvajal',
        despues_del_cierre: true,
      }),
    );
  });

  it('con la caja abierta no, y un cierre de otra empresa no existe', async () => {
    const { r, s } = armar();
    const dto = { tipo: 'retiro' as const, monto: 1, motivo: 'x' };
    r.turno.mockResolvedValue({ ...TURNO, cerrada_en: null });
    await expect(s.anotarEnElCierre(CAMILA, 38, dto)).rejects.toThrow(
      /sigue abierta/,
    );
    r.turno.mockResolvedValue(null);
    await expect(s.quitarMovimiento(CAMILA, 38, 1)).rejects.toThrow(
      /no existe/,
    );
    expect(r.agregarMovimiento).not.toHaveBeenCalled();
    expect(r.cambiarMovimiento).not.toHaveBeenCalled();
  });

  it('al corregir guarda lo que decía antes; sin cambios no escribe', async () => {
    const { r, s } = armar();
    const igual = {
      tipo: 'gasto' as const,
      monto: 15000,
      motivo: 'pago de taxi',
    };
    await s.corregirMovimiento(CAMILA, 38, 1, igual);
    expect(r.cambiarMovimiento).not.toHaveBeenCalled();
    await s.corregirMovimiento(CAMILA, 38, 1, { ...igual, monto: 12000 });
    expect(r.cambiarMovimiento).toHaveBeenCalledWith(
      1,
      38,
      1,
      expect.objectContaining({
        monto: 12000,
        cambios: [
          expect.objectContaining({
            antes: expect.objectContaining({ monto: 15000 }),
            por: 'Camila Carvajal',
          }),
        ],
      }),
    );
  });

  it('del pago de un evento se corrige solo el medio', async () => {
    const { r, s } = armar();
    r.movimientos.mockResolvedValue([
      mov({
        tipo: 'ingreso',
        monto: 348800,
        motivo: 'Evento 798',
        medio: 'credito',
        pago_grupo: GRUPO,
      }),
    ]);
    await s.corregirMovimiento(CAMILA, 38, 1, {
      tipo: 'gasto',
      monto: 1,
      motivo: 'otro',
      medio: 'debito',
    });
    expect(r.cambiarMovimiento).toHaveBeenCalledWith(
      1,
      38,
      1,
      expect.objectContaining({
        tipo: 'ingreso',
        monto: 348800,
        motivo: 'Evento 798',
        medio: 'debito',
      }),
    );
  });

  it('quitar no borra: anota quién y cuándo', async () => {
    const { r, s } = armar();
    await s.quitarMovimiento(CAMILA, 38, 1);
    expect(r.cambiarMovimiento).toHaveBeenCalledWith(
      1,
      38,
      1,
      expect.objectContaining({
        anulado_por_nombre: 'Camila Carvajal',
        anulado_en: expect.any(String),
      }),
    );
  });
});

describe('traer el pago de un evento (§9.86)', () => {
  it('los de los días del turno en Chile, cada pago una vez y sin los ya puestos', async () => {
    const { r, s } = armar();
    r.pagosDeEventos.mockResolvedValue([
      parte({ monto: 300000 }),
      parte({ monto: 48800 }),
      parte({ pago_grupo: 'b', medio: 'Efectivo', monto: 1000 }),
      parte({ pago_grupo: 'c' }),
    ]);
    r.pagosEnCaja.mockResolvedValue(new Set(['c']));
    const pagos = await s.pagosDeEventos(CAMILA, 38);
    expect(r.pagosDeEventos).toHaveBeenCalledWith(1, {
      desde: '2026-12-15',
      hasta: '2026-12-15',
    });
    expect(pagos).toEqual([
      expect.objectContaining({
        pago_grupo: GRUPO,
        monto: 348800,
        // «Tarjeta» no dice si fue débito o crédito: se pregunta.
        medio: null,
        medio_en_eventia: 'Tarjeta',
      }),
      expect.objectContaining({ pago_grupo: 'b', medio: 'efectivo' }),
    ]);
  });

  it('entra como ingreso con su monto; dos veces, no', async () => {
    const { r, s } = armar();
    const dto = { pago_grupo: GRUPO, medio: 'debito' as const };
    await s.traerPagoDeEvento(CAMILA, 38, dto);
    expect(r.agregarMovimiento).toHaveBeenCalledWith(
      expect.objectContaining({
        tipo: 'ingreso',
        monto: 348800,
        medio: 'debito',
        motivo: 'Evento 798 · Club de Adulto Mayor',
        pago_grupo: GRUPO,
      }),
    );
    r.agregarMovimiento.mockRejectedValue({ code: '23505' });
    await expect(s.traerPagoDeEvento(CAMILA, 38, dto)).rejects.toThrow(
      'ya está en una caja',
    );
    r.pagosDeEventos.mockResolvedValue([]);
    await expect(s.traerPagoDeEvento(CAMILA, 38, dto)).rejects.toThrow(
      /no es de los días/,
    );
  });
});
