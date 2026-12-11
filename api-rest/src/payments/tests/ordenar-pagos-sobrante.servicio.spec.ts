import { ConflictException } from '@nestjs/common';
import { Base, Q, usuario, type Cuota, type Pieza } from './base-de-la-varita';

// PAGARON DE MÁS: LA VARITA Y LO QUE SOBRA (doc 14 §Ordenar pagos, caso 353).

/**
 * El 353 tal como está en producción (Vicente Castillo, total $1.814.100,
 * realizada): tres transferencias. La última está cargada por $888.350 y su
 * comprobante dice $925.700 («Se transfieren 37.350 adicional y se
 * devolveran al cliente»). Felipe: «si la suma de los comprobantes es más
 * de lo que cuesta el evento, hay un reembolso».
 */
function caso353(base: Base) {
  const cuota = (
    id: string,
    n: number,
    amount: number,
    due_date: string,
    payment_type: string,
  ): Cuota => ({
    id,
    quotation_id: Q,
    payment_number: n,
    amount,
    due_date,
    status: 'pagado',
    paid_date: due_date,
    payment_type,
    notes: null,
  });
  base.cuotas = [
    cuota('k1', 1, 925750, '2026-01-28', 'Pago de reserva - 50% del total'),
    cuota('k2', 2, 888350, '2026-02-20', 'Pago final - 50% del total'),
  ];
  const pieza = (
    id: number,
    payment_id: string,
    amount: number,
    grupo: string,
    fecha: string,
    archivo: string,
  ): Pieza => ({
    id,
    payment_id,
    quotation_id: Q,
    amount,
    transaction_date: fecha,
    created_at: `${fecha}T15:00:00Z`,
    pago_grupo: grupo,
    payment_method: 'Transferencia',
    notes: null,
    receipt_photo_url: `c1/payment-receipts/${Q}/${archivo}`,
  });
  base.piezas = [
    pieza(329, 'k1', 300000, 'G329', '2026-01-28', 'a.jpeg'),
    pieza(330, 'k1', 625750, 'G330', '2026-01-30', 'b.jpeg'),
    pieza(335, 'k2', 888350, 'G335', '2026-02-20', 'c.jpeg'),
  ];
  const leida = (archivo: string, monto: number, fecha: string) => ({
    ruta: `c1/payment-receipts/${Q}/${archivo}`,
    es_comprobante: true,
    monto,
    fecha,
    medio: 'Transferencia',
  });
  base.lecturas = [
    leida('a.jpeg', 300000, '2026-01-28'),
    leida('b.jpeg', 625750, '2026-01-30'),
    leida('c.jpeg', 925700, '2026-02-20'),
  ];
}

describe('Pagaron de más: la varita propone el reembolso (caso 353)', () => {
  const TOTAL = 1814100;
  const SOBRA = 37350;

  it('propone 3 cuotas que suman el total y los $37.350 que sobran, con el registro en lo que dice el comprobante', async () => {
    const base = new Base();
    caso353(base);
    const { varita } = base.servicios('realizada', TOTAL);
    const r = await varita.proponer(Q, 1);
    expect(r.puede).toBe(true);
    expect(r.yaOrdenado).toBe(false);
    expect(r.pagos.map((p) => [p.monto, p.fecha, p.comprobante])).toEqual([
      [300000, '2026-01-28', 'calza'],
      [625750, '2026-01-30', 'calza'],
      [888350, '2026-02-20', 'calza'],
    ]);
    expect(r.pagos[2]).toMatchObject({
      transferencia: 925700,
      cargado: 888350,
    });
    expect(r.pagos.reduce((s, p) => s + p.monto, 0)).toBe(TOTAL);
    expect(r.saldos).toEqual([]);
    expect(r.sobra).toEqual({
      transferido: 1851450,
      cuesta: TOTAL,
      sobra: SOBRA,
      yaReembolsado: 0,
      yaAdicional: 0,
      porDecidir: SOBRA,
    });
    expect(r.avisos).toContain(
      'Pago 3: cargado por $888.350, el comprobante dice $925.700. El registro queda en $925.700, lo que dice el comprobante.',
    );
  });

  it('«Sí, ordenar» sin decidir lo que sobra no ordena', async () => {
    const base = new Base();
    caso353(base);
    const { varita } = base.servicios('realizada', TOTAL);
    const { huella } = await varita.proponer(Q, 1);
    await expect(varita.aplicar(Q, huella, usuario)).rejects.toThrow(
      /Sobran \$37\.350/,
    );
    expect(base.fotos).toHaveLength(0);
  });

  // UN ENVÍO A LA VEZ (mejora 5 de la revisión del 11-12-2026; migración
  // 244): dos «Sí, ordenar» al mismo tiempo, un solo reembolso.
  it('dos «Sí, ordenar» al mismo tiempo: entra uno y nace un solo reembolso', async () => {
    const base = new Base();
    caso353(base);
    const { varita } = base.servicios('realizada', TOTAL);
    const { huella } = await varita.proponer(Q, 1);
    const envio = () =>
      varita.aplicar(Q, huella, usuario, {
        monto: SOBRA,
        destino: 'reembolso',
      });
    const [a, b] = await Promise.allSettled([envio(), envio()]);
    expect([a.status, b.status].sort()).toEqual(['fulfilled', 'rejected']);
    expect(base.reembolsos).toEqual([{ amount: SOBRA, is_paid: false }]);
    expect(base.candados.size).toBe(0);
    // El reintento: la huella ya no calza.
    await expect(envio()).rejects.toBeInstanceOf(ConflictException);
    expect(base.reembolsos).toHaveLength(1);
  });

  it('si lo que sobra cambió mientras se revisaba, 409', async () => {
    const base = new Base();
    caso353(base);
    const { varita } = base.servicios('realizada', TOTAL);
    const { huella } = await varita.proponer(Q, 1);
    await expect(
      varita.aplicar(Q, huella, usuario, {
        monto: 30000,
        destino: 'reembolso',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('«Se devuelve», todavía no: las cuotas no pasan del total, el banco cuadra y nace el reembolso pendiente; la segunda vez ya está ordenado', async () => {
    const base = new Base();
    caso353(base);
    const { varita } = base.servicios('realizada', TOTAL);
    const { huella } = await varita.proponer(Q, 1);
    const r = await varita.aplicar(Q, huella, usuario, {
      monto: SOBRA,
      destino: 'reembolso',
    });
    expect(r.ordenado).toBe(true);
    expect(base.plan()).toEqual([
      [1, 300000, '2026-01-28', 'Pago 1 · Transferencia', 'pagado'],
      [2, 625750, '2026-01-30', 'Pago 2 · Transferencia', 'pagado'],
      [3, 888350, '2026-02-20', 'Pago 3 · Transferencia', 'pagado'],
    ]);
    // Lo que entró al banco: $1.851.450, la tercera con lo del comprobante.
    expect(base.piezas.reduce((s, p) => s + Number(p.amount), 0)).toBe(1851450);
    const tercera = base.piezas.find((p) => p.id === 335)!;
    expect(tercera.amount).toBe(925700);
    expect(base.cuotas.find((c) => c.id === tercera.payment_id)!.amount).toBe(
      888350,
    );
    expect(base.piezas).toHaveLength(3);
    expect(base.reembolsos).toEqual([{ amount: SOBRA, is_paid: false }]);
    const [, nota] = base.bitacora.create.mock.calls[0] as [
      unknown,
      { note: string },
    ];
    expect(nota.note).toMatch(
      // El rastro: el monto de antes y el de después (mejora 3, 11-12-2026).
      /Corregido al comprobante: pago 3 de \$888\.350 a \$925\.700\. Sobraba plata: nace un reembolso de \$37\.350/,
    );

    const otra = await varita.proponer(Q, 1);
    expect(otra.yaOrdenado).toBe(true);
    expect(otra.sobra?.porDecidir).toBe(0);
  });

  it('«Se devuelve», ya se le devolvió: el reembolso queda pagado con su fecha y su medio', async () => {
    const base = new Base();
    caso353(base);
    const { varita } = base.servicios('realizada', TOTAL);
    const { huella } = await varita.proponer(Q, 1);
    await varita.aplicar(Q, huella, usuario, {
      monto: SOBRA,
      destino: 'reembolso',
      devuelto: { fecha: '2026-02-25', medio: 'Transferencia' },
    });
    expect(base.reembolsos).toEqual([
      {
        amount: SOBRA,
        is_paid: true,
        refund_date: '2026-02-25',
        payment_method: 'Transferencia',
      },
    ]);
  });

  it('«Se cobró un adicional»: sin reembolso, la cuota queda pagada con más de lo que vale y la varita no vuelve a preguntar', async () => {
    const base = new Base();
    caso353(base);
    const { varita } = base.servicios('realizada', TOTAL);
    const { huella } = await varita.proponer(Q, 1);
    await varita.aplicar(Q, huella, usuario, {
      monto: SOBRA,
      destino: 'adicional',
    });
    expect(base.reembolsos).toEqual([]);
    expect(base.adicionales).toEqual([SOBRA]);
    const otra = await varita.proponer(Q, 1);
    expect(otra.yaOrdenado).toBe(true);
    expect(otra.sobra).toMatchObject({ yaAdicional: SOBRA, porDecidir: 0 });
  });

  it('un reembolso que ya existe cubre lo que sobra: no se pregunta de nuevo', async () => {
    const base = new Base();
    caso353(base);
    base.reembolsos = [{ amount: SOBRA, is_paid: false }];
    const { varita } = base.servicios('realizada', TOTAL);
    const r = await varita.proponer(Q, 1);
    expect(r.sobra?.porDecidir).toBe(0);
    await varita.aplicar(Q, r.huella, usuario);
    expect(base.reembolsos).toEqual([{ amount: SOBRA, is_paid: false }]);
  });

  it('un comprobante que dice MENOS que lo cargado: el registro baja y la diferencia queda por cobrar', async () => {
    const base = new Base();
    caso353(base);
    base.lecturas[2].monto = 800000;
    const { varita } = base.servicios('realizada', TOTAL);
    const r = await varita.proponer(Q, 1);
    expect(r.puede).toBe(true);
    expect(r.sobra).toBeUndefined();
    expect(r.pagos[2]).toMatchObject({ monto: 800000, cargado: 888350 });
    expect(r.saldos.map((s) => s.amount)).toEqual([88350]);
    await varita.aplicar(Q, r.huella, usuario);
    expect(base.piezas.find((p) => p.id === 335)!.amount).toBe(800000);
    expect(base.plan().map((c) => c[1])).toEqual([
      300000, 625750, 800000, 88350,
    ]);
  });
});
