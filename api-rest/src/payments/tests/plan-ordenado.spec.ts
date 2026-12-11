import {
  comentarioDelPago,
  huellaDelPlan,
  pagosReales,
  planOrdenado,
  revisarComprobante,
  type CuotaParaOrdenar,
  type PiezaParaOrdenar,
} from '../plan-ordenado';

// LA VARITA «ORDENAR PAGOS» (doc 14 §Ordenar pagos, Felipe 10-12-2026).

const HOY = '2026-12-10';

const cuota = (
  id: string,
  n: number,
  amount: number,
  due_date: string,
  extra: Partial<CuotaParaOrdenar> = {},
): CuotaParaOrdenar => ({
  id,
  payment_number: n,
  amount,
  due_date,
  status: 'pendiente',
  payment_type: `Cuota ${n}`,
  notes: null,
  ...extra,
});

let siguiente = 1;
const pieza = (
  payment_id: string,
  amount: number,
  pago_grupo: string,
  transaction_date: string,
  created_at: string,
  extra: Partial<PiezaParaOrdenar> = {},
): PiezaParaOrdenar => ({
  id: siguiente++,
  payment_id,
  amount,
  pago_grupo,
  transaction_date,
  created_at,
  payment_method: 'Transferencia',
  notes: null,
  receipt_photo_url: null,
  ...extra,
});

/** Lo que deja la varita en la base: cada cuota en su fila (las nuevas con
 *  un id inventado) y cada pago en UNA pieza, en su cuota. */
function aplicado(
  cuotas: readonly CuotaParaOrdenar[],
  piezas: readonly PiezaParaOrdenar[],
  total: number,
) {
  const r = planOrdenado(cuotas, piezas, total, HOY);
  if (!r.ok) throw new Error(r.motivo);
  let k = 0;
  const nuevas: CuotaParaOrdenar[] = r.cuotas.map((c) => ({
    id: c.id ?? `nueva-${++k}`,
    payment_number: c.payment_number,
    amount: c.amount,
    due_date: c.due_date,
    status: c.status,
    payment_type: c.payment_type,
    notes: c.notes,
    pagadaPorFuera: c.tipo === 'por_fuera',
  }));
  const piezasNuevas: PiezaParaOrdenar[] = r.pagos.map((p) => {
    const i = r.cuotas.findIndex((c) => c.grupo === p.grupo);
    const primera = piezas.find((x) => x.id === p.pieza)!;
    return { ...primera, payment_id: nuevas[i].id, amount: p.monto };
  });
  return { r, cuotas: nuevas, piezas: piezasNuevas };
}

describe('planOrdenado — el ejemplo de Felipe', () => {
  // Cuotas 1.271.219 (pagada), 949.718 (= 844.937 + 104.781) y 305.763
  // con 183.063 abonado; dos transferencias del 01-12: $1.376.000 y
  // $1.028.000. Total 2.526.700.
  const cuotas = [
    cuota('c1', 1, 1271219, '2026-11-15', { status: 'pagado' }),
    cuota('c2', 2, 949718, '2026-12-01', {
      status: 'pagado',
      notes: 'según convenio',
    }),
    cuota('c3', 3, 305763, '2026-12-20', { payment_type: 'Saldo final' }),
  ];
  const piezas = [
    pieza('c1', 1271219, 'A', '2026-12-01', '2026-12-01T10:00:00Z'),
    pieza('c2', 104781, 'A', '2026-12-01', '2026-12-01T10:00:00Z'),
    pieza('c2', 844937, 'B', '2026-12-01', '2026-12-01T11:00:00Z'),
    pieza('c3', 183063, 'B', '2026-12-01', '2026-12-01T11:00:00Z'),
  ];

  it('$1.376.000, $1.028.000 y saldo $122.700 con la fecha de la cuota 3', () => {
    const r = planOrdenado(cuotas, piezas, 2526700, HOY);
    if (!r.ok) throw new Error(r.motivo);
    expect(r.yaOrdenado).toBe(false);
    expect(
      r.cuotas.map((c) => [
        c.payment_number,
        c.amount,
        c.due_date,
        c.payment_type,
        c.status,
      ]),
    ).toEqual([
      [1, 1376000, '2026-12-01', 'Pago 1 · Transferencia', 'pagado'],
      [2, 1028000, '2026-12-01', 'Pago 2 · Transferencia', 'pagado'],
      [3, 122700, '2026-12-20', 'Saldo final', 'pendiente'],
    ]);
    expect(r.total).toBe(2526700);
  });

  it('reutiliza las filas: la del saldo conserva la suya; las pagadas pasan a los pagos', () => {
    const r = planOrdenado(cuotas, piezas, 2526700, HOY);
    if (!r.ok) throw new Error(r.motivo);
    expect(r.cuotas.map((c) => c.id)).toEqual(['c1', 'c2', 'c3']);
    expect(r.borrar).toEqual([]);
  });

  it('cada pago queda en su primera pieza y se juntan las demás', () => {
    const r = planOrdenado(cuotas, piezas, 2526700, HOY);
    if (!r.ok) throw new Error(r.motivo);
    expect(r.pagos.map((p) => [p.monto, p.pieza, p.sobran.length])).toEqual([
      [1376000, piezas[0].id, 1],
      [1028000, piezas[2].id, 1],
    ]);
  });

  it('aplicarla dos veces no cambia nada (ya ordenado)', () => {
    const una = aplicado(cuotas, piezas, 2526700);
    const dos = planOrdenado(una.cuotas, una.piezas, 2526700, HOY);
    if (!dos.ok) throw new Error(dos.motivo);
    expect(dos.yaOrdenado).toBe(true);
    expect(dos.cuotas.map((c) => [c.id, c.amount, c.due_date])).toEqual(
      una.r.cuotas.map((c, i) => [una.cuotas[i].id, c.amount, c.due_date]),
    );
    expect(dos.borrar).toEqual([]);
  });

  it('el saldo vencido queda vencido', () => {
    const r = planOrdenado(cuotas, piezas, 2526700, '2026-12-21');
    if (!r.ok) throw new Error(r.motivo);
    expect(r.cuotas[2].status).toBe('vencido');
  });
});

describe('planOrdenado — los casos', () => {
  it('las «pagadas por fuera» quedan primero e intactas', () => {
    const cuotas = [
      cuota('v1', 1, 300000, '2026-12-05'),
      cuota('f1', 2, 200000, '2026-10-01', {
        status: 'pagado',
        pagadaPorFuera: true,
        payment_type: 'Abono viejo',
      }),
      cuota('v2', 3, 500000, '2026-12-30'),
    ];
    const piezas = [
      pieza('v1', 400000, 'A', '2026-12-02', '2026-12-02T09:00Z'),
    ];
    const r = planOrdenado(cuotas, piezas, 1000000, HOY);
    if (!r.ok) throw new Error(r.motivo);
    expect(r.cuotas.map((c) => [c.tipo, c.id, c.amount])).toEqual([
      ['por_fuera', 'f1', 200000],
      ['pago', 'v1', 400000],
      ['saldo', 'v2', 400000],
    ]);
    expect(r.cuotas[0].payment_type).toBe('Abono viejo');
  });

  it('la cuota a medias se junta con la que sigue; las pendientes enteras conservan su fecha, comentario y nota (caso 798)', () => {
    const cuotas = [
      cuota('a', 1, 500000, '2026-11-01'),
      cuota('b', 2, 300000, '2027-01-10', { notes: 'nota b' }),
      cuota('c', 3, 200000, '2027-02-10', { payment_type: 'Saldo' }),
      cuota('d', 4, 100000, '2027-03-10', { notes: 'nota d' }),
    ];
    const piezas = [pieza('a', 600000, 'P', '2026-11-02', '2026-11-02T00:00Z')];
    const r = planOrdenado(cuotas, piezas, 1100000, HOY);
    if (!r.ok) throw new Error(r.motivo);
    expect(
      r.cuotas.map((c) => [c.amount, c.due_date, c.payment_type, c.notes]),
    ).toEqual([
      [600000, '2026-11-02', 'Pago 1 · Transferencia', null],
      // Los $200.000 que le faltaron a la cuota 2 van a la 3, con su fecha.
      [400000, '2027-02-10', 'Saldo', null],
      [100000, '2027-03-10', 'Cuota 4', 'nota d'],
    ]);
    // La fila de la cuota corta queda libre: pasa a ser la del pago.
    expect(r.cuotas.map((c) => c.id)).toEqual(['a', 'c', 'd']);
    expect(r.borrar).toEqual(['b']);
  });

  it('caso 798: $200.000 pagados de una cuota de $205.800 → el pago y $486.000 el 15-12', () => {
    const cuotas = [
      cuota('c1', 1, 205800, '2026-12-11'),
      cuota('c2', 2, 480200, '2026-12-15'),
    ];
    const piezas = [
      pieza('c1', 200000, 'P', '2026-12-01', '2026-12-01T12:00Z'),
    ];
    const r = planOrdenado(cuotas, piezas, 686000, HOY);
    if (!r.ok) throw new Error(r.motivo);
    expect(r.cuotas.map((c) => [c.amount, c.due_date, c.status, c.id])).toEqual(
      [
        [200000, '2026-12-01', 'pagado', 'c1'],
        [486000, '2026-12-15', 'pendiente', 'c2'],
      ],
    );
    // Aplicada, la varita ya no cambia nada.
    const ya = aplicado(cuotas, piezas, 686000);
    const otra = planOrdenado(ya.cuotas, ya.piezas, 686000, HOY);
    expect(otra.ok && otra.yaOrdenado).toBe(true);
  });

  it('sin cuota que siga, lo que falta queda en una sola cuota con la fecha de la última', () => {
    const cuotas = [
      cuota('c1', 1, 300000, '2026-12-11'),
      cuota('c2', 2, 205800, '2026-12-20', { notes: 'saldo final' }),
    ];
    const piezas = [
      pieza('c1', 300000, 'P', '2026-12-01', '2026-12-01T12:00Z'),
      pieza('c2', 200000, 'Q', '2026-12-05', '2026-12-05T12:00Z'),
    ];
    const r = planOrdenado(cuotas, piezas, 505800, HOY);
    if (!r.ok) throw new Error(r.motivo);
    expect(r.cuotas.map((c) => [c.amount, c.due_date, c.notes])).toEqual([
      [300000, '2026-12-01', null],
      [200000, '2026-12-05', null],
      [5800, '2026-12-20', 'saldo final'],
    ]);
  });

  it('todo pagado: una cuota por pago, sin juntar nada', () => {
    const cuotas = [
      cuota('c1', 1, 205800, '2026-12-11'),
      cuota('c2', 2, 480200, '2026-12-15'),
    ];
    const piezas = [
      pieza('c1', 200000, 'P', '2026-12-01', '2026-12-01T12:00Z'),
      pieza('c1', 486000, 'Q', '2026-12-09', '2026-12-09T12:00Z'),
    ];
    const r = planOrdenado(cuotas, piezas, 686000, HOY);
    if (!r.ok) throw new Error(r.motivo);
    expect(r.cuotas.map((c) => [c.amount, c.status])).toEqual([
      [200000, 'pagado'],
      [486000, 'pagado'],
    ]);
  });

  it('más pagos que cuotas: nacen cuotas nuevas (id null)', () => {
    const cuotas = [cuota('a', 1, 1000000, '2026-12-01')];
    const piezas = [
      pieza('a', 300000, 'P1', '2026-11-01', '2026-11-01T00:00Z'),
      pieza('a', 300000, 'P2', '2026-11-05', '2026-11-05T00:00Z'),
    ];
    const r = planOrdenado(cuotas, piezas, 1000000, HOY);
    if (!r.ok) throw new Error(r.motivo);
    expect(r.cuotas.map((c) => [c.tipo, c.id, c.amount])).toEqual([
      ['pago', null, 300000],
      ['pago', null, 300000],
      ['saldo', 'a', 400000],
    ]);
    expect(r.cuotas[2].status).toBe('vencido');
  });

  it('menos pagos que cuotas pagadas: las filas que sobran se borran', () => {
    const cuotas = [
      cuota('a', 1, 100000, '2026-11-01', { status: 'pagado' }),
      cuota('b', 2, 100000, '2026-11-15', { status: 'pagado' }),
      cuota('c', 3, 100000, '2026-12-30'),
    ];
    const piezas = [
      pieza('a', 100000, 'P', '2026-11-01', '2026-11-01T00:00Z'),
      pieza('b', 100000, 'P', '2026-11-01', '2026-11-01T00:00Z'),
    ];
    const r = planOrdenado(cuotas, piezas, 300000, HOY);
    if (!r.ok) throw new Error(r.motivo);
    expect(r.cuotas.map((c) => [c.id, c.amount])).toEqual([
      ['a', 200000],
      ['c', 100000],
    ]);
    expect(r.borrar).toEqual(['b']);
  });

  it('todo pagado: solo cuotas de pagos, ninguna en $0', () => {
    const cuotas = [
      cuota('a', 1, 500000, '2026-11-01', { status: 'pagado' }),
      cuota('b', 2, 500000, '2026-12-01', { status: 'pagado' }),
    ];
    const piezas = [
      pieza('a', 500000, 'P', '2026-11-03', '2026-11-03T00:00Z'),
      pieza('b', 200000, 'P', '2026-11-03', '2026-11-03T00:00Z'),
      pieza('b', 300000, 'Q', '2026-11-20', '2026-11-20T00:00Z'),
    ];
    const r = planOrdenado(cuotas, piezas, 1000000, HOY);
    if (!r.ok) throw new Error(r.motivo);
    expect(r.cuotas.map((c) => c.amount)).toEqual([700000, 300000]);
    expect(r.cuotas.every((c) => c.amount > 0)).toBe(true);
  });

  it('los pagos van por fecha y, a igual fecha, por cuándo se registraron', () => {
    const piezas = [
      pieza('a', 100000, 'TARDE', '2026-12-01', '2026-12-01T15:00Z'),
      pieza('a', 200000, 'ANTES', '2026-11-20', '2026-12-05T00:00Z'),
      pieza('a', 300000, 'TEMPRANO', '2026-12-01', '2026-12-01T08:00Z'),
    ];
    expect(pagosReales(piezas).map((p) => p.grupo)).toEqual([
      'ANTES',
      'TEMPRANO',
      'TARDE',
    ]);
  });

  it('el medio sale de la primera pieza; sin medio, «Pago N»', () => {
    expect(comentarioDelPago(3, 'Cheque')).toBe('Pago 3 · Cheque');
    expect(comentarioDelPago(3, null)).toBe('Pago 3');
  });

  it('suma al peso con montos que llegan como texto', () => {
    const cuotas = [
      cuota('a', 1, '1000000.00' as unknown as number, '2027-01-01'),
    ];
    const piezas = [
      pieza(
        'a',
        '250000' as unknown as number,
        'P',
        '2026-12-01',
        '2026-12-01T00:00Z',
      ),
    ];
    const r = planOrdenado(cuotas, piezas, '1000000', HOY);
    if (!r.ok) throw new Error(r.motivo);
    expect(r.cuotas.map((c) => c.amount)).toEqual([250000, 750000]);
  });
});

describe('planOrdenado — cuándo no ordena', () => {
  it('sin pagos', () => {
    const r = planOrdenado([cuota('a', 1, 100, '2027-01-01')], [], 100, HOY);
    expect(r.ok).toBe(false);
  });

  it('un registro en $0', () => {
    const r = planOrdenado(
      [cuota('a', 1, 100, '2027-01-01')],
      [pieza('a', 0, 'P', '2026-12-01', '2026-12-01T00:00Z')],
      100,
      HOY,
    );
    expect(r).toEqual(
      expect.objectContaining({
        ok: false,
        motivo: expect.stringMatching(/\$0/),
      }),
    );
  });

  it('el plan no suma el total (el portero)', () => {
    const r = planOrdenado(
      [cuota('a', 1, 900, '2027-01-01')],
      [pieza('a', 100, 'P', '2026-12-01', '2026-12-01T00:00Z')],
      1000,
      HOY,
    );
    expect(r.ok).toBe(false);
  });

  it('lo pagado supera lo que se cobra', () => {
    const r = planOrdenado(
      [cuota('a', 1, 1000, '2027-01-01')],
      [pieza('a', 1200, 'P', '2026-12-01', '2026-12-01T00:00Z')],
      1000,
      HOY,
    );
    expect(r.ok).toBe(false);
  });

  it('una pieza sin cuota', () => {
    const r = planOrdenado(
      [cuota('a', 1, 1000, '2027-01-01')],
      [
        {
          ...pieza('a', 100, 'P', '2026-12-01', '2026-12-01T00:00Z'),
          payment_id: null,
        },
      ],
      1000,
      HOY,
    );
    expect(r.ok).toBe(false);
  });
});

describe('«ya ordenado»', () => {
  it('un pago partido en dos cuotas NO está ordenado', () => {
    const r = planOrdenado(
      [
        cuota('a', 1, 500, '2026-12-01', { status: 'pagado' }),
        cuota('b', 2, 500, '2027-01-01'),
      ],
      [
        pieza('a', 500, 'P', '2026-12-01', '2026-12-01T00:00Z'),
        pieza('b', 100, 'P', '2026-12-01', '2026-12-01T00:00Z'),
      ],
      1000,
      HOY,
    );
    expect(r.ok && r.yaOrdenado).toBe(false);
  });

  it('una cuota por pago, exacta, y el resto sin piezas: ordenado', () => {
    const r = planOrdenado(
      [
        cuota('a', 1, 600, '2026-12-01', { status: 'pagado' }),
        cuota('b', 2, 400, '2027-01-01'),
      ],
      [
        pieza('a', 400, 'P', '2026-12-01', '2026-12-01T00:00Z'),
        pieza('a', 200, 'P', '2026-12-01', '2026-12-01T00:00Z'),
      ],
      1000,
      HOY,
    );
    // Dos piezas del mismo pago en su cuota: el orden ya está (no exige
    // juntarlas).
    expect(r.ok && r.yaOrdenado).toBe(true);
  });

  it('la por fuera después de una viva: no está ordenado', () => {
    const r = planOrdenado(
      [
        cuota('a', 1, 600, '2026-12-01', { status: 'pagado' }),
        cuota('f', 2, 400, '2026-10-01', {
          status: 'pagado',
          pagadaPorFuera: true,
        }),
      ],
      [pieza('a', 600, 'P', '2026-12-01', '2026-12-01T00:00Z')],
      1000,
      HOY,
    );
    expect(r.ok && r.yaOrdenado).toBe(false);
  });
});

describe('huellaDelPlan', () => {
  const cuotas = [cuota('a', 1, 1000, '2027-01-01')];
  const piezas = [pieza('a', 100, 'P', '2026-12-01', '2026-12-01T00:00Z')];

  it('no depende del orden en que llegan las filas', () => {
    const dos = [cuota('b', 2, 1, '2027-02-01'), ...cuotas];
    expect(huellaDelPlan(dos, piezas, 1001)).toBe(
      huellaDelPlan([...dos].reverse(), piezas, 1001),
    );
  });

  it('cambia si cambia un monto, una pieza o el total', () => {
    const base = huellaDelPlan(cuotas, piezas, 1000);
    expect(
      huellaDelPlan([{ ...cuotas[0], amount: 999 }], piezas, 1000),
    ).not.toBe(base);
    expect(
      huellaDelPlan(cuotas, [{ ...piezas[0], amount: 101 }], 1000),
    ).not.toBe(base);
    expect(huellaDelPlan(cuotas, piezas, 1001)).not.toBe(base);
  });
});

describe('revisarComprobante — la IA solo revisa', () => {
  const pago = {
    numero: 2,
    monto: 1028000,
    fecha: '2026-12-01',
    comprobante: 'c1/payment-receipts/q/p/x.jpg',
  };

  it('calza', () => {
    expect(
      revisarComprobante(pago, {
        es_comprobante: true,
        monto: 1028000,
        fecha: '2026-12-01',
      }),
    ).toEqual({ estado: 'calza', aviso: null });
  });

  it('no calza: dice qué y que se ordena con lo cargado', () => {
    const r = revisarComprobante(pago, {
      es_comprobante: true,
      monto: 1082000,
      fecha: '2026-11-30',
    });
    expect(r.estado).toBe('no_calza');
    expect(r.aviso).toMatch(/\$1\.082\.000/);
    expect(r.aviso).toMatch(/30-11-2026/);
    expect(r.aviso).toMatch(/con lo cargado/);
  });

  it('no es un comprobante', () => {
    expect(
      revisarComprobante(pago, {
        es_comprobante: false,
        monto: null,
        fecha: null,
      }).estado,
    ).toBe('no_calza');
  });

  it('sin comprobante y sin leer', () => {
    expect(
      revisarComprobante({ ...pago, comprobante: null }, undefined).estado,
    ).toBe('sin_comprobante');
    expect(revisarComprobante(pago, undefined).estado).toBe('sin_leer');
  });
});

describe('Con tope: pagaron de más (caso 353)', () => {
  it('sin tope frena como siempre; con tope las cuotas suman el total, el que cruza se queda con lo que cabe y el que ya no cabe va a esa cuota', () => {
    const cuotas = [cuota('k1', 1, 100000, '2026-01-01')];
    const piezas = [
      pieza('k1', 80000, 'A', '2026-01-01', '2026-01-01T10:00:00Z'),
      pieza('k1', 30000, 'B', '2026-01-02', '2026-01-02T10:00:00Z'),
      pieza('k1', 5000, 'C', '2026-01-03', '2026-01-03T10:00:00Z'),
    ];
    expect(planOrdenado(cuotas, piezas, 100000, HOY).ok).toBe(false);
    const r = planOrdenado(cuotas, piezas, 100000, HOY, { tope: true });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.sobrante).toBe(15000);
    expect(r.cuotas.map((c) => [c.amount, c.grupo])).toEqual([
      [80000, 'A'],
      [20000, 'B'],
    ]);
    expect(r.cuotaDelPago).toEqual({ A: 'A', B: 'B', C: 'B' });
  });

  it('con tope y sin ninguna cuota por cobrar, frena: no hay dónde dejar la plata', () => {
    const r = planOrdenado(
      [
        cuota('k1', 1, 100000, '2026-01-01', {
          status: 'pagado',
          pagadaPorFuera: true,
        }),
      ],
      [pieza('k1', 5000, 'A', '2026-01-03', '2026-01-03T10:00:00Z')],
      100000,
      HOY,
      { tope: true },
    );
    expect(r.ok).toBe(false);
  });
});
