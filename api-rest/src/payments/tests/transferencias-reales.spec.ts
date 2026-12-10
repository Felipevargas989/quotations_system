import type { LeidoDelComprobante } from '../plan-ordenado';
import {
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
    });
  });

  it('el efectivo va con lo cargado, sin comprobante', () => {
    const r = revisarPorComprobante(
      [pago('A', 80000, '2026-11-05', 'Efectivo', null)],
      con({}),
    );
    expect(r).toEqual({ ok: true, uniones: [] });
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

  it('un comprobante que no calza con lo cargado (monto o fecha) no ordena', () => {
    const r = revisarPorComprobante(
      [pago('A', 100000, '2026-01-01'), pago('B', 50000, '2026-01-02')],
      con({
        'A.jpg': leido(90000, '2026-01-01'),
        'B.jpg': leido(50000, '2026-01-03'),
      }),
    );
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.pendientes.map((x) => x.tipo)).toEqual(['no_calza', 'no_calza']);
    expect(r.pendientes[0].texto).toMatch(
      /el comprobante dice \$90\.000 del 01-01-2026/,
    );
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
