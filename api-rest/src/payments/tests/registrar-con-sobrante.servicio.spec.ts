import { BadRequestException, ConflictException } from '@nestjs/common';
import { Base, Q, type Cuota, type Pieza } from './base-de-la-varita';

// PAGARON DE MÁS AL REGISTRAR UN PAGO (doc 14 §Ordenar pagos, caso 353,
// sprint 2; Felipe, 11-12-2026): «Registrar pago», a mano o con lo que leyó
// BelIA, anota lo que llegó al banco aunque pase el saldo, y lo que sobra
// se decide con la misma pieza de la varita.

const cuota = (
  id: string,
  n: number,
  amount: number,
  status: string,
): Cuota => ({
  id,
  quotation_id: Q,
  payment_number: n,
  amount,
  due_date: n === 1 ? '2026-01-28' : '2026-02-20',
  status,
  paid_date: status === 'pagado' ? '2026-01-30' : null,
  payment_type: null,
  notes: null,
});
const pieza = (id: number, payment_id: string, amount: number): Pieza => ({
  id,
  payment_id,
  quotation_id: Q,
  amount,
  transaction_date: '2026-01-28',
  created_at: `2026-01-28T1${id % 10}:00:00Z`,
  pago_grupo: `G${id}`,
  payment_method: 'Transferencia',
  notes: null,
  receipt_photo_url: null,
});

/** El 353 justo antes de la última transferencia: falta $888.350. */
function antesDelUltimoPago(base: Base) {
  base.cuotas = [
    cuota('k1', 1, 925750, 'pagado'),
    cuota('k2', 2, 888350, 'pendiente'),
  ];
  base.piezas = [pieza(329, 'k1', 300000), pieza(330, 'k1', 625750)];
}

const pago = (amount: number, extra = {}) => ({
  quotation_id: Q,
  amount,
  payment_method: 'Transferencia',
  transaction_date: '2026-02-20',
  notes: 'Se transfieren 37.350 adicional y se devolveran al cliente',
  ...extra,
});

const sumaPiezas = (base: Base) =>
  base.piezas.reduce((s, p) => s + p.amount, 0);

describe('Registrar un pago que pasa el saldo (caso 353, sprint 2)', () => {
  it('dice cuánto sobra antes de registrar, sin cambiar nada', async () => {
    const base = new Base();
    antesDelUltimoPago(base);
    const { registro } = base.servicios('realizada', 1814100);
    const sobra = await registro.cuantoSobra(Q, 925700, 1);
    expect(sobra).toEqual({
      transferido: 1851450,
      cuesta: 1814100,
      sobra: 37350,
      yaReembolsado: 0,
      yaAdicional: 0,
      porDecidir: 37350,
    });
    expect(base.piezas).toHaveLength(2);
  });

  it('un pago que cabe en el saldo no pregunta nada', async () => {
    const base = new Base();
    antesDelUltimoPago(base);
    const { registro } = base.servicios('realizada', 1814100);
    expect((await registro.cuantoSobra(Q, 888350, 1)).porDecidir).toBe(0);
    await registro.registrar(pago(888350), 1, 'u1');
    expect(sumaPiezas(base)).toBe(1814100);
    expect(base.reembolsos).toEqual([]);
  });

  it('sin decidir lo que sobra no registra nada (400)', async () => {
    const base = new Base();
    antesDelUltimoPago(base);
    const { registro } = base.servicios('realizada', 1814100);
    await expect(registro.registrar(pago(925700), 1, 'u1')).rejects.toThrow(
      BadRequestException,
    );
    expect(base.piezas).toHaveLength(2);
  });

  it('si lo que sobra cambió, 409 y no registra nada', async () => {
    const base = new Base();
    antesDelUltimoPago(base);
    const { registro } = base.servicios('realizada', 1814100);
    await expect(
      registro.registrar(
        pago(925700, { sobrante: { monto: 30000, destino: 'reembolso' } }),
        1,
        'u1',
      ),
    ).rejects.toThrow(ConflictException);
    expect(base.piezas).toHaveLength(2);
  });

  it('«Se devuelve», todavía no: anota lo del banco y nace el reembolso pendiente', async () => {
    const base = new Base();
    antesDelUltimoPago(base);
    const { registro } = base.servicios('realizada', 1814100);
    const r = await registro.registrar(
      pago(925700, { sobrante: { monto: 37350, destino: 'reembolso' } }),
      1,
      'u1',
    );
    expect(sumaPiezas(base)).toBe(1851450);
    expect(base.piezas.find((p) => p.amount === 925700)).toBeDefined();
    // Las cuotas no cambian de valor: la última queda pagada de más.
    expect(base.plan().map((c) => [c[1], c[4]])).toEqual([
      [925750, 'pagado'],
      [888350, 'pagado'],
    ]);
    expect(base.reembolsos).toEqual([{ amount: 37350, is_paid: false }]);
    expect(r).toMatchObject({
      sobrante: 'nace un reembolso de $37.350 por devolver al cliente',
    });
    // Con el reembolso anotado, ya no queda nada por decidir.
    expect((await registro.cuantoSobra(Q, 1, 1)).porDecidir).toBe(1);
  });

  it('«Sí, ya se le devolvió»: el reembolso queda devuelto con su fecha y medio', async () => {
    const base = new Base();
    antesDelUltimoPago(base);
    const { registro } = base.servicios('realizada', 1814100);
    await registro.registrar(
      pago(925700, {
        sobrante: {
          monto: 37350,
          destino: 'reembolso',
          devuelto: { fecha: '2026-02-25', medio: 'Transferencia' },
        },
      }),
      1,
      'u1',
    );
    expect(base.reembolsos).toEqual([
      {
        amount: 37350,
        is_paid: true,
        refund_date: '2026-02-25',
        payment_method: 'Transferencia',
      },
    ]);
    const [, , cambio] = base.refunds.registrar.mock.calls[0] as unknown as [
      unknown,
      unknown,
      { notes: string },
    ];
    expect(cambio.notes).toBe(
      'Devuelto al cliente: lo anotó «Registrar pago».',
    );
  });

  it('«Se cobró un adicional»: sin reembolso, queda anotado (migración 242)', async () => {
    const base = new Base();
    antesDelUltimoPago(base);
    const { registro } = base.servicios('realizada', 1814100);
    await registro.registrar(
      pago(925700, { sobrante: { monto: 37350, destino: 'adicional' } }),
      1,
      'u1',
    );
    expect(base.reembolsos).toEqual([]);
    expect(base.adicionalesDelRegistro).toEqual([37350]);
    expect(base.ordenarRepo.anotarAdicionalDelRegistro).toHaveBeenCalledWith(
      1,
      Q,
      37350,
      'u1',
    );
    // La varita después no lo vuelve a preguntar.
    expect((await registro.cuantoSobra(Q, 1, 1)).porDecidir).toBe(1);
  });

  it('con el evento ya pagado (saldo $0) deja registrar un adicional', async () => {
    const base = new Base();
    base.cuotas = [
      cuota('k1', 1, 925750, 'pagado'),
      cuota('k2', 2, 888350, 'pagado'),
    ];
    base.piezas = [pieza(329, 'k1', 925750), pieza(335, 'k2', 888350)];
    const { registro } = base.servicios('realizada', 1814100);
    await registro.registrar(
      pago(50000, { sobrante: { monto: 50000, destino: 'adicional' } }),
      1,
      'u1',
    );
    const nueva = base.piezas.find((p) => p.amount === 50000)!;
    expect(nueva.payment_id).toBe('k2');
    expect(base.adicionalesDelRegistro).toEqual([50000]);
    expect(base.plan().map((c) => c[1])).toEqual([925750, 888350]);
  });

  it('lo que ya es reembolso no se vuelve a preguntar', async () => {
    const base = new Base();
    antesDelUltimoPago(base);
    base.reembolsos = [{ amount: 37350, is_paid: false }];
    const { registro } = base.servicios('realizada', 1814100);
    const sobra = await registro.cuantoSobra(Q, 925700, 1);
    expect(sobra.porDecidir).toBe(0);
    await registro.registrar(pago(925700), 1, 'u1');
    expect(sumaPiezas(base)).toBe(1851450);
    expect(base.reembolsos).toHaveLength(1);
  });

  it('si el reembolso no se anota, el pago queda y lo dice', async () => {
    const base = new Base();
    antesDelUltimoPago(base);
    base.refunds.create.mockRejectedValueOnce(new Error('caída'));
    const { registro } = base.servicios('realizada', 1814100);
    await expect(
      registro.registrar(
        pago(925700, { sobrante: { monto: 37350, destino: 'reembolso' } }),
        1,
        'u1',
      ),
    ).rejects.toThrow(/Registré el pago, pero no pude anotar los \$37\.350/);
    expect(sumaPiezas(base)).toBe(1851450);
  });
});
