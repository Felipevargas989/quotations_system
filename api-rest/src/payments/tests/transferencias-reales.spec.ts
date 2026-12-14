import type { LeidoDelComprobante } from '../plan-ordenado';
import {
  ajustarAlComprobante,
  esEfectivo,
  juntarPorComprobante,
  revisarPorComprobante,
  type PagoParaRevisar,
} from '../transferencias-reales';

// LA VARITA ORDENA POR EL COMPROBANTE LEÍDO (Felipe, 10-12-2026, caso 210).

const pago = (
  grupo: string,
  monto: number,
  fecha: string,
  medio: string | null = 'Transferencia',
  comprobante: string | null = `${grupo}.jpg`,
): PagoParaRevisar => ({ grupo, monto, fecha, medio, comprobante });

const leido = (
  monto: number | null,
  fecha: string | null,
  es_comprobante = true,
): LeidoDelComprobante => ({ es_comprobante, monto, fecha });

const con =
  (lecturas: Record<string, LeidoDelComprobante>) => (p: PagoParaRevisar) =>
    p.comprobante ? lecturas[p.comprobante] : undefined;

describe('revisarPorComprobante', () => {
  it('caso 210: dos registros con el mismo comprobante de $135.000 se juntan en una transferencia', () => {
    const pagos = [
      pago('A', 131250, '2025-10-23'),
      pago('B', 3750, '2025-10-23'),
      pago('C', 37500, '2025-12-14'),
    ];
    const r = revisarPorComprobante(
      pagos,
      con({
        'A.jpg': leido(135000, '2025-10-23'),
        'B.jpg': leido(135000, '2025-10-23'),
        'C.jpg': leido(37500, '2025-12-14'),
      }),
    );
    expect(r).toEqual({
      ok: true,
      uniones: [
        {
          destino: 'A',
          grupos: ['A', 'B'],
          monto: 135000,
          fecha: '2025-10-23',
        },
      ],
      fechas: [],
      ajustes: [],
    });
  });

  it('el efectivo va con lo cargado, sin comprobante', () => {
    const r = revisarPorComprobante(
      [pago('A', 80000, '2026-11-05', 'Efectivo', null)],
      con({}),
    );
    expect(r).toEqual({ ok: true, uniones: [], fechas: [], ajustes: [] });
  });

  it('tarjeta, cheque y «Otro» exigen comprobante como la transferencia', () => {
    for (const medio of ['Tarjeta', 'Cheque', 'Otro', null]) {
      const r = revisarPorComprobante(
        [pago('A', 80000, '2026-11-05', medio, null)],
        con({}),
      );
      expect(r.ok).toBe(false);
    }
  });

  it('caso 496: el comprobante que no se abre pide cargarlo de nuevo, no «vuelve a apretar»', () => {
    const r = revisarPorComprobante(
      [
        pago('A', 300000, '2026-01-28'),
        pago('B', 925700, '2026-02-20', 'Transferencia', null),
      ],
      con({
        'A.jpg': {
          es_comprobante: false,
          monto: null,
          fecha: null,
          noSeAbre: true,
        },
      }),
    );
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.pendientes.map((x) => x.texto)).toEqual([
      'Transferencia de $300.000 del 28-01-2026: su comprobante no se puede abrir (el archivo no está). Cárgalo de nuevo con «Rectificar» en ese pago.',
      'Transferencia de $925.700 del 20-02-2026: no tiene comprobante. Cárgalo con «Rectificar» en ese pago.',
    ]);
    expect(r.pendientes.some((x) => /apretar/.test(x.texto))).toBe(false);
  });

  it('sin comprobante, sin leer, no es comprobante o ilegible: no ordena y dice cuál', () => {
    const r = revisarPorComprobante(
      [
        pago('A', 100, '2026-01-01', 'Transferencia', null),
        pago('B', 200, '2026-01-02'),
        pago('C', 300, '2026-01-03'),
        pago('D', 400, '2026-01-04'),
      ],
      con({
        'C.jpg': leido(null, null, false),
        'D.jpg': leido(400, null),
      }),
    );
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.pendientes.map((x) => [x.tipo, x.grupos])).toEqual([
      ['sin_comprobante', ['A']],
      ['sin_leer', ['B']],
      ['no_es_comprobante', ['C']],
      ['ilegible', ['D']],
    ]);
    expect(r.pendientes[0].texto).toBe(
      'Transferencia de $100 del 01-01-2026: no tiene comprobante. Cárgalo con «Rectificar» en ese pago.',
    );
  });

  it('el comprobante manda (caso 353): un pago cargado por otro monto queda en lo que dice su comprobante, por más o por menos', () => {
    const r = revisarPorComprobante(
      [
        pago('A', 100000, '2026-01-01'),
        pago('B', 50000, '2026-01-02'),
        pago('C', 888350, '2026-02-20'),
      ],
      con({
        'A.jpg': leido(90000, '2026-01-01'),
        'B.jpg': leido(50000, '2026-01-02'),
        'C.jpg': leido(925700, '2026-02-20'),
      }),
    );
    expect(r).toEqual({
      ok: true,
      uniones: [],
      fechas: [],
      ajustes: [
        { grupo: 'A', cargado: 100000, comprobante: 90000 },
        { grupo: 'C', cargado: 888350, comprobante: 925700 },
      ],
    });
  });

  it('ajustarAlComprobante: la diferencia va a la primera pieza del pago', () => {
    const pieza = (
      id: number,
      grupo: string,
      amount: number,
      creado: string,
    ) => ({
      id,
      pago_grupo: grupo,
      amount,
      created_at: creado,
    });
    const piezas = [
      pieza(9, 'C', 500000, '2026-02-20T10:00:00Z'),
      pieza(7, 'C', 388350, '2026-02-20T10:00:00Z'),
      pieza(5, 'A', 100000, '2026-01-01T10:00:00Z'),
    ];
    expect(
      ajustarAlComprobante(piezas, [
        { grupo: 'C', cargado: 888350, comprobante: 925700 },
      ]).map((p) => [p.id, p.amount]),
    ).toEqual([
      [9, 500000],
      [7, 425700],
      [5, 100000],
    ]);
  });

  it('caso 413: el monto calza y solo difiere la fecha → ordena igual, con la fecha del comprobante (sin tope de días)', () => {
    const r = revisarPorComprobante(
      [
        pago('A', 1271219, '2026-05-07'),
        pago('B', 104781, '2026-05-07'),
        pago('C', 844937, '2026-12-02'),
        pago('D', 183063, '2026-12-02'),
        pago('E', 122700, '2026-12-10'),
        pago('F', 50000, '2026-12-30'),
      ],
      con({
        'A.jpg': leido(1376000, '2026-05-07'),
        'B.jpg': leido(1376000, '2026-05-07'),
        'C.jpg': leido(1028000, '2026-12-01'),
        'D.jpg': leido(1028000, '2026-12-01'),
        'E.jpg': leido(122700, '2026-12-10'),
        // Un pago solo, con 40 días de diferencia: tampoco frena.
        'F.jpg': leido(50000, '2026-11-20'),
      }),
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(
      r.uniones.map((u) => [u.destino, u.grupos, u.monto, u.fecha]),
    ).toEqual([
      ['A', ['A', 'B'], 1376000, '2026-05-07'],
      ['C', ['C', 'D'], 1028000, '2026-12-01'],
    ]);
    expect(r.fechas).toEqual([
      { grupo: 'C', cargadas: ['2026-12-02'], comprobante: '2026-12-01' },
      { grupo: 'F', cargadas: ['2026-12-30'], comprobante: '2026-11-20' },
    ]);
  });

  it('soltar la fecha no junta dos transferencias del mismo monto con comprobantes de días distintos', () => {
    const r = revisarPorComprobante(
      [pago('A', 100000, '2026-03-01'), pago('B', 100000, '2026-03-01')],
      con({
        'A.jpg': leido(100000, '2026-03-01'),
        'B.jpg': leido(100000, '2026-04-01'),
      }),
    );
    expect(r).toEqual({
      ok: true,
      uniones: [],
      fechas: [
        { grupo: 'B', cargadas: ['2026-03-01'], comprobante: '2026-04-01' },
      ],
      ajustes: [],
    });
  });

  it('gemelos: dos pagos cargados por el monto del mismo comprobante leído → pregunta y no ordena', () => {
    const r = revisarPorComprobante(
      [pago('A', 135000, '2025-10-23'), pago('B', 135000, '2025-10-23')],
      con({
        'A.jpg': leido(135000, '2025-10-23'),
        'B.jpg': leido(135000, '2025-10-23'),
      }),
    );
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.pendientes).toHaveLength(1);
    expect(r.pendientes[0].tipo).toBe('gemelos');
    expect(r.pendientes[0].texto).toMatch(/parecen la misma transferencia/);
  });

  describe('gemelos con número de operación (caso 486)', () => {
    const DIA = '2026-08-20';
    const revisar = (...l: Partial<LeidoDelComprobante>[]) =>
      revisarPorComprobante(
        l.map((_, i) => pago(`P${i}`, 10400, DIA)),
        con(
          Object.fromEntries(
            l.map((x, i) => [`P${i}.jpg`, { ...leido(10400, DIA), ...x }]),
          ),
        ),
      );

    it('números distintos: son pagos distintos y ordena, sin juntarlos', () => {
      expect(
        revisar(
          { operacion: '153115', hora: '15:41' },
          { operacion: '303719', hora: '15:43' },
        ),
      ).toEqual({ ok: true, uniones: [], fechas: [], ajustes: [] });
    });

    it('el mismo número: está cargado dos veces, aunque haya un tercero distinto', () => {
      const r = revisar(
        { operacion: '153115' },
        { operacion: '303719' },
        { operacion: '153115' },
      );
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.pendientes[0].texto).toMatch(/Borra el repetido/);
    });

    it('si falta un número, o la hora es la misma, no ordena', () => {
      for (const r of [
        revisar({ operacion: '153115' }, { operacion: '' }),
        revisar(
          { operacion: '153115', hora: '15:41' },
          { operacion: '153116', hora: '15:41' },
        ),
      ]) {
        expect(r.ok).toBe(false);
        if (!r.ok) expect(r.pendientes[0].texto).toMatch(/no pude distinguir/);
      }
    });

    it('caso 210 con números mal leídos: igual se juntan, nunca se duplican', () => {
      const r = revisarPorComprobante(
        [pago('A', 131250, DIA), pago('B', 3750, DIA)],
        con({
          'A.jpg': { ...leido(135000, DIA), operacion: '1234' },
          'B.jpg': { ...leido(135000, DIA), operacion: '1235' },
        }),
      );
      expect(r.ok && r.uniones).toHaveLength(1);
    });
  });

  it('varios pagos con el mismo comprobante que no suman lo leído: no calza', () => {
    const r = revisarPorComprobante(
      [pago('A', 100000, '2025-10-23'), pago('B', 3750, '2025-10-23')],
      con({
        'A.jpg': leido(135000, '2025-10-23'),
        'B.jpg': leido(135000, '2025-10-23'),
      }),
    );
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.pendientes[0].texto).toMatch(/lo cargado suma \$103\.750/);
  });

  it('esEfectivo reconoce el medio sin importar mayúsculas', () => {
    expect(esEfectivo('Efectivo')).toBe(true);
    expect(esEfectivo('efectivo en recepción')).toBe(true);
    expect(esEfectivo('Transferencia')).toBe(false);
    expect(esEfectivo(null)).toBe(false);
  });
});

describe('juntarPorComprobante', () => {
  it('las piezas de los pagos que se juntan toman el grupo del primero', () => {
    const piezas = [
      { id: 1, pago_grupo: 'A' },
      { id: 2, pago_grupo: 'B' },
      { id: 3, pago_grupo: 'C' },
    ];
    expect(
      juntarPorComprobante(piezas, [
        { destino: 'A', grupos: ['A', 'B'], monto: 1, fecha: 'x' },
      ]).map((p) => p.pago_grupo),
    ).toEqual(['A', 'A', 'C']);
  });
});
