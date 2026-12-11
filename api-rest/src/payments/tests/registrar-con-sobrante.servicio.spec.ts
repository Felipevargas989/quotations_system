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

// UNA SOLA BASE (revisión del 11-12-2026, falla 1): lo que sobra se mide
// contra el total de la cotización, no contra la suma de las cuotas. Una
// rebaja con todo pagado deja las cuotas en lo pagado y un reembolso
// contra el total: antes las dos bases no calzaban y $10.000 entraban sin
// preguntar.
describe('Registrar después de una rebaja (falla 1 de la revisión)', () => {
  it('total $100.000 → $80.000 con todo pagado: $10.000 más se preguntan', async () => {
    const base = new Base();
    base.cuotas = [
      cuota('k1', 1, 50000, 'pagado'),
      cuota('k2', 2, 50000, 'pagado'),
    ];
    base.piezas = [pieza(1, 'k1', 50000), pieza(2, 'k2', 50000)];
    base.reembolsos = [{ amount: 20000, is_paid: false }];
    const { registro } = base.servicios('aceptada', 80000);
    expect(await registro.cuantoSobra(Q, 10000, 1)).toMatchObject({
      cuesta: 80000,
      sobra: 30000,
      yaReembolsado: 20000,
      porDecidir: 10000,
    });
    await expect(registro.registrar(pago(10000), 1, 'u1')).rejects.toThrow(
      BadRequestException,
    );
    expect(base.piezas).toHaveLength(2);
  });
});

// ERRORES QUE NO SE TRAGAN (revisión del 11-12-2026, mejora 4): solo la
// falta de la migración se acepta en silencio.
describe('Lo que sobra con la base caída', () => {
  it('un error cualquiera al leer los adicionales corta, no decide de nuevo', async () => {
    const base = new Base();
    antesDelUltimoPago(base);
    base.ordenarRepo.adicionalDelRegistro.mockRejectedValueOnce(
      Object.assign(new Error('se cortó la conexión'), { code: '08006' }),
    );
    const { registro } = base.servicios('realizada', 1814100);
    await expect(registro.cuantoSobra(Q, 925700, 1)).rejects.toThrow(
      'se cortó la conexión',
    );
  });

  it('sin la migración 242 todavía, sigue como si no hubiera adicionales', async () => {
    const base = new Base();
    antesDelUltimoPago(base);
    base.ordenarRepo.adicionalDelRegistro.mockRejectedValueOnce(
      Object.assign(new Error('relation does not exist'), { code: '42P01' }),
    );
    const { registro } = base.servicios('realizada', 1814100);
    expect((await registro.cuantoSobra(Q, 925700, 1)).porDecidir).toBe(37350);
  });
});

// UN ENVÍO A LA VEZ (revisión del 11-12-2026, mejora 5; migración 243): dos
// pestañas que registran lo mismo al mismo tiempo no hacen nacer dos
// reembolsos.
describe('Doble envío de «Registrar pago» con lo que sobra', () => {
  it('al mismo tiempo: entra uno, el otro recibe 409 y nace un solo reembolso', async () => {
    const base = new Base();
    antesDelUltimoPago(base);
    const { registro } = base.servicios('realizada', 1814100);
    const envio = () =>
      registro.registrar(
        pago(925700, { sobrante: { monto: 37350, destino: 'reembolso' } }),
        1,
        'u1',
      );
    const [a, b] = await Promise.allSettled([envio(), envio()]);
    expect([a.status, b.status].sort()).toEqual(['fulfilled', 'rejected']);
    const rechazo = [a, b].find((x) => x.status === 'rejected');
    expect(rechazo?.reason).toBeInstanceOf(ConflictException);
    expect(base.reembolsos).toEqual([{ amount: 37350, is_paid: false }]);
    expect(sumaPiezas(base)).toBe(1851450);
    // El candado se soltó: el reintento ya no tiene nada por decidir.
    expect(base.candados.size).toBe(0);
    await expect(envio()).rejects.toThrow(ConflictException);
    expect(base.reembolsos).toHaveLength(1);
  });

  it('si el registro falla, el candado se suelta igual', async () => {
    const base = new Base();
    antesDelUltimoPago(base);
    const { registro } = base.servicios('realizada', 1814100);
    await expect(registro.registrar(pago(925700), 1, 'u1')).rejects.toThrow(
      BadRequestException,
    );
    expect(base.candados.size).toBe(0);
  });
});

// RECTIFICAR UN PAGO (Felipe, 11-12-2026; falla del 496): con el monto
// igual se guarda sin tope; si sube y pasa el saldo, la misma pregunta.
describe('Rectificar un pago en un evento con sobrante (caso 496)', () => {
  /** El 496 del lab: el 353 con su reembolso de $37.350 y un adicional de
   *  $50.000. Lo abonado (1.901.450) pasa la suma de las cuotas. */
  async function el496(base: Base) {
    antesDelUltimoPago(base);
    const { registro } = base.servicios('realizada', 1814100);
    await registro.registrar(
      pago(925700, { sobrante: { monto: 37350, destino: 'reembolso' } }),
      1,
      'u1',
    );
    await registro.registrar(
      pago(50000, { sobrante: { monto: 50000, destino: 'adicional' } }),
      1,
      'u1',
    );
    const grande = base.piezas.find((p) => p.amount === 925700)!;
    return { registro, grande };
  }

  it('cambiar el medio y cargar el comprobante, con el monto igual, se guarda (antes daba 400)', async () => {
    const base = new Base();
    const { registro, grande } = await el496(base);
    await registro.rectificar(
      grande.id,
      {
        amount: 925700,
        payment_method: 'Tarjeta',
        receipt_photo_url: 'c1/payment-receipts/q/comprobante.jpg',
      },
      1,
      'u1',
    );
    expect(grande.payment_method).toBe('Tarjeta');
    expect(grande.receipt_photo_url).toBe(
      'c1/payment-receipts/q/comprobante.jpg',
    );
    expect(sumaPiezas(base)).toBe(1901450);
    expect(base.reembolsos).toHaveLength(1);
    expect(base.adicionalesDelRegistro).toEqual([50000]);
  });

  it('bajar el monto se guarda sin preguntar', async () => {
    const base = new Base();
    const { registro, grande } = await el496(base);
    await registro.rectificar(grande.id, { amount: 900000 }, 1, 'u1');
    expect(sumaPiezas(base)).toBe(1875750);
  });

  it('subir el monto pasando el saldo: la misma pregunta de «Registrar pago»; sin decidir no guarda', async () => {
    const base = new Base();
    const { registro, grande } = await el496(base);
    await expect(
      registro.rectificar(grande.id, { amount: 935700 }, 1, 'u1'),
    ).rejects.toThrow(
      'Con este monto sobran $10.000: elige si se devuelven al cliente o si se cobró un adicional.',
    );
    expect(sumaPiezas(base)).toBe(1901450);
  });

  it('subir el monto con «Se cobró un adicional»: guarda y anota el adicional', async () => {
    const base = new Base();
    const { registro, grande } = await el496(base);
    const r = await registro.rectificar(
      grande.id,
      { amount: 935700, sobrante: { monto: 10000, destino: 'adicional' } },
      1,
      'u1',
    );
    expect(sumaPiezas(base)).toBe(1911450);
    expect(base.adicionalesDelRegistro).toEqual([50000, 10000]);
    expect(r).toMatchObject({
      sobrante: '$10.000 quedaron como un adicional cobrado',
    });
  });

  it('subir el monto dentro del saldo no pregunta', async () => {
    const base = new Base();
    antesDelUltimoPago(base);
    const { registro } = base.servicios('realizada', 1814100);
    await registro.rectificar(330, { amount: 700000 }, 1, 'u1');
    expect(sumaPiezas(base)).toBe(1000000);
  });
});
