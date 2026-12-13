import { CierresDeCabanasService } from '../cierres.service';
import { faltanEn, tramosDe } from '../mover';

// LAS CABAÑAS SIGUEN A LA FECHA (doc 26 §5.5; Felipe, 13-12-2026). Un
// Aloha de mentira con 6 cabañas de 6 y 6 de 4, ocupadas noche por noche.

const QID = '7b9f6c0e-1a2b-4c3d-8e9f-0a1b2c3d4e5f';
const TOTAL: Record<string, number> = { u6: 6, u4: 6 };
const NOMBRE: Record<string, string> = {
  u6: 'Cabaña para 6 personas',
  u4: 'Cabaña para 4 personas',
};
type Reserva = { id: string; unidad: string; llegada: string; salida: string };
type Fila = {
  id: number;
  unit_id: string;
  tipo: string;
  llegada: string;
  salida: string;
  aloha_reserva_id: string;
  codigo: string | null;
  estado: string;
};

const noches = (a: string, b: string) => {
  const r: string[] = [];
  for (let t = Date.parse(a); t < Date.parse(b); t += 86_400_000)
    r.push(new Date(t).toISOString().slice(0, 10));
  return r;
};

/** Un evento del 10 al 14 de marzo con sus cabañas ya cerradas. */
const armar = (propias: Record<string, number> = { u6: 2, u4: 1 }) => {
  const reservas: Reserva[] = [];
  const filas: Fila[] = [];
  const pasos: string[] = [];
  let n = 0;
  const tomar = (unidad: string, llegada: string, salida: string) => {
    const r = { id: `r${++n}`, unidad, llegada, salida };
    reservas.push(r);
    return r;
  };
  const anotar = (r: Reserva) =>
    filas.push({
      id: filas.length + 1,
      unit_id: r.unidad,
      tipo: NOMBRE[r.unidad],
      llegada: r.llegada,
      salida: r.salida,
      aloha_reserva_id: r.id,
      codigo: r.id.toUpperCase(),
      estado: 'cerrada',
    });
  for (const [u, k] of Object.entries(propias))
    for (let i = 0; i < k; i++) anotar(tomar(u, '2027-03-10', '2027-03-14'));

  const libresDe = (u: string, a: string, b: string) =>
    Math.min(
      ...noches(a, b).map(
        (d) =>
          TOTAL[u] -
          reservas.filter(
            (r) => r.unidad === u && r.llegada <= d && d < r.salida,
          ).length,
      ),
    );
  const cliente = {
    puedeCerrar: true,
    unidades: jest.fn(() =>
      Promise.resolve(
        Object.keys(TOTAL).map((u) => ({
          id: u,
          name: NOMBRE[u],
          max_adults: u === 'u6' ? 6 : 4,
        })),
      ),
    ),
    libres: jest.fn((a: string, b: string) =>
      Promise.resolve(
        Object.keys(TOTAL).map((u) => ({
          unit_id: u,
          remaining_capacity: libresDe(u, a, b),
        })),
      ),
    ),
    cerrarCabana: jest.fn(
      (p: { unitId: string; llegada: string; salida: string }) => {
        if (libresDe(p.unitId, p.llegada, p.salida) < 1)
          return Promise.reject(new Error('ocupada'));
        pasos.push('cerrar');
        const r = tomar(p.unitId, p.llegada, p.salida);
        return Promise.resolve({ id: r.id, code: r.id.toUpperCase() });
      },
    ),
    cancelarReserva: jest.fn((id: string) => {
      const i = reservas.findIndex((r) => r.id === id);
      if (i >= 0) reservas.splice(i, 1);
      pasos.push('soltar');
      return Promise.resolve({ id });
    }),
  };
  const repo = {
    cotizacion: jest.fn(() =>
      Promise.resolve({
        id: QID,
        quotation_number: 873,
        event_date: '2027-03-10',
        event_end_date: '2027-03-14',
        cliente: 'Joker',
        casillas: [],
      }),
    ),
    deLaCotizacion: jest.fn(() =>
      Promise.resolve(filas.map((f) => ({ ...f }))),
    ),
    guardar: jest.fn((_: number, f: Omit<Fila, 'id' | 'estado'>) => {
      filas.push({ ...f, id: filas.length + 1, estado: 'cerrada' });
      return Promise.resolve();
    }),
    cancelado: jest.fn((_: number, id: number) => {
      filas.find((f) => f.id === id)!.estado = 'cancelada';
      return Promise.resolve();
    }),
  };
  const servicio = new CierresDeCabanasService(
    repo as never,
    cliente as never,
    { get: () => '1' } as never,
    { setContext: jest.fn(), info: jest.fn(), warn: jest.fn() } as never,
  );
  const vigentes = () =>
    filas
      .filter((f) => f.estado === 'cerrada')
      .map((f) => `${f.unit_id} ${f.llegada} ${f.salida}`)
      .sort();
  return { servicio, cliente, reservas, pasos, tomar, vigentes };
};
const al = (llegada: string, salida: string) => ({ llegada, salida });

describe('mover las cabañas con la fecha', () => {
  it('a días libres: toma las nuevas y después suelta las de antes', async () => {
    const t = armar();
    const r = await t.servicio.mover(
      1,
      QID,
      al('2027-03-20', '2027-03-24'),
      'u',
    );
    expect(r?.cerradas).toHaveLength(3);
    expect(r?.sinLiberar).toEqual([]);
    expect(t.pasos).toEqual([
      ...Array<string>(3).fill('cerrar'),
      ...Array<string>(3).fill('soltar'),
    ]);
    expect(t.vigentes()).toEqual([
      'u4 2027-03-20 2027-03-24',
      'u6 2027-03-20 2027-03-24',
      'u6 2027-03-20 2027-03-24',
    ]);
    expect(t.reservas).toHaveLength(3);
  });

  it('sin espacio: avisa cuántas faltan y no toca nada', async () => {
    const t = armar();
    for (let i = 0; i < 5; i++) t.tomar('u6', '2027-03-21', '2027-03-22');
    await expect(
      t.servicio.mover(1, QID, al('2027-03-20', '2027-03-24'), 'u'),
    ).rejects.toThrow(
      'No se puede cambiar la fecha: del 20-03 al 24-03 hay cabañas ocupadas en Aloha (faltan 1 de 2 «Cabaña para 6 personas»)',
    );
    expect(t.pasos).toEqual([]);
    expect(t.vigentes()).toContain('u6 2027-03-10 2027-03-14');
  });

  it('correr un par de días con todo tomado: las suyas cuentan como libres', async () => {
    const t = armar({ u6: 6, u4: 1 });
    const r = await t.servicio.mover(
      1,
      QID,
      al('2027-03-12', '2027-03-16'),
      'u',
    );
    expect(r?.cerradas).toHaveLength(7);
    expect(t.pasos[0]).toBe('soltar');
    expect(t.reservas).toHaveLength(7);
    expect(t.reservas.every((x) => x.llegada === '2027-03-12')).toBe(true);
  });

  it('al correrla, la noche nueva ocupada por otro sí avisa', async () => {
    const t = armar({ u6: 6 });
    t.tomar('u6', '2027-03-15', '2027-03-16');
    await expect(
      t.servicio.mover(1, QID, al('2027-03-12', '2027-03-16'), 'u'),
    ).rejects.toThrow('faltan 1 de 6');
    expect(t.pasos).toEqual([]);
  });

  it('si Aloha falla a medio camino, quedan como estaban', async () => {
    const t = armar({ u6: 6 });
    const real = t.cliente.cerrarCabana.getMockImplementation()!;
    let k = 0;
    t.cliente.cerrarCabana.mockImplementation((p) =>
      ++k === 3 ? Promise.reject(new Error('caída')) : real(p),
    );
    await expect(
      t.servicio.mover(1, QID, al('2027-03-12', '2027-03-16'), 'u'),
    ).rejects.toThrow('Las cabañas quedaron como estaban');
    expect(t.vigentes()).toEqual(
      Array<string>(6).fill('u6 2027-03-10 2027-03-14'),
    );
    expect(t.reservas).toHaveLength(6);
  });

  it('si Aloha no responde, no deja cambiar la fecha', async () => {
    const t = armar();
    t.cliente.libres.mockRejectedValueOnce(new Error('caída'));
    await expect(
      t.servicio.mover(1, QID, al('2027-03-20', '2027-03-24'), 'u'),
    ).rejects.toThrow('Aloha no responde');
  });

  it('sin cabañas cerradas, o ya en esas noches, no hace nada', async () => {
    expect(
      await armar({}).servicio.mover(
        1,
        QID,
        al('2027-03-20', '2027-03-24'),
        'u',
      ),
    ).toBeNull();
    const t = armar();
    expect(
      await t.servicio.mover(1, QID, al('2027-03-10', '2027-03-14'), 'u'),
    ).toBeNull();
    expect(t.cliente.libres).not.toHaveBeenCalled();
  });
});

describe('las noches por tramos', () => {
  const propia = {
    unit_id: 'u6',
    llegada: '2027-03-10',
    salida: '2027-03-14',
  };

  it('corta donde terminan las de hoy', () => {
    expect(tramosDe(al('2027-03-12', '2027-03-16'), [propia])).toEqual([
      al('2027-03-12', '2027-03-14'),
      al('2027-03-14', '2027-03-16'),
    ]);
  });

  it('suma las propias solo donde estaban', () => {
    const tipos = [{ unit_id: 'u6', libres: 0 }];
    expect(
      faltanEn(al('2027-03-12', '2027-03-14'), { u6: 1 }, [propia], tipos),
    ).toEqual({ conLasPropias: { u6: 0 }, sinLasPropias: true });
    expect(
      faltanEn(al('2027-03-14', '2027-03-16'), { u6: 1 }, [propia], tipos),
    ).toEqual({ conLasPropias: { u6: 1 }, sinLasPropias: true });
  });
});
