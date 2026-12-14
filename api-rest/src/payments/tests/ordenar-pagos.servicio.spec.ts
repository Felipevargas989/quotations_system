import { ConflictException } from '@nestjs/common';
import type { PlanDeLlenado } from '../cuotas-que-se-llenan';

/**
 * LA VARITA «ORDENAR PAGOS» — DE PUNTA A PUNTA (doc 14 §Ordenar pagos,
 * Felipe 10-12-2026). Los servicios reales contra una base en memoria que,
 * como la de verdad, no deja borrar una cuota con pagos colgando. Demuestra
 * que `rellenarCuotas`, al final, no vuelve a partir nada.
 */

import {
  Base,
  HOY_LEJANO,
  Q,
  usuario,
  type Cuota,
  type Pieza,
} from './base-de-la-varita';

/** El ejemplo de Felipe: cuotas 1.271.219 / 949.718 / 305.763, dos
 *  transferencias del 01-12 ($1.376.000 y $1.028.000), total 2.526.700. */
function ejemplo(base: Base) {
  const c = (
    id: string,
    n: number,
    amount: number,
    due_date: string,
    status: string,
  ): Cuota => ({
    id,
    quotation_id: Q,
    payment_number: n,
    amount,
    due_date,
    status,
    paid_date: null,
    payment_type: n === 3 ? 'Saldo final' : `Cuota ${n}`,
    notes: n === 3 ? 'antes del evento' : null,
  });
  base.cuotas = [
    c('c1', 1, 1271219, '2026-11-15', 'pagado'),
    c('c2', 2, 949718, '2026-12-01', 'pagado'),
    c('c3', 3, 305763, '2099-12-20', 'pendiente'),
  ];
  const p = (
    id: number,
    payment_id: string,
    amount: number,
    grupo: string,
    hora: string,
  ): Pieza => ({
    id,
    payment_id,
    quotation_id: Q,
    amount,
    transaction_date: HOY_LEJANO,
    created_at: `2026-12-01T${hora}:00Z`,
    pago_grupo: grupo,
    payment_method: 'Transferencia',
    notes: null,
    receipt_photo_url:
      id === 1
        ? 'c1/payment-receipts/q/c1/a.jpg'
        : id === 3
          ? 'c1/payment-receipts/q/c1/b.jpg'
          : null,
  });
  base.lecturas = [
    {
      ruta: 'c1/payment-receipts/q/c1/a.jpg',
      es_comprobante: true,
      monto: 1376000,
      fecha: HOY_LEJANO,
      medio: 'Transferencia',
    },
    {
      ruta: 'c1/payment-receipts/q/c1/b.jpg',
      es_comprobante: true,
      monto: 1028000,
      fecha: HOY_LEJANO,
      medio: 'Transferencia',
    },
  ];
  base.piezas = [
    p(1, 'c1', 1271219, 'A', '10:00'),
    p(2, 'c2', 104781, 'A', '10:00'),
    p(3, 'c2', 844937, 'B', '11:00'),
    p(4, 'c3', 183063, 'B', '11:00'),
  ];
}

describe('La varita «Ordenar pagos» (servicio)', () => {
  it('proponer no cambia nada y muestra el orden', async () => {
    const base = new Base();
    ejemplo(base);
    const antes = JSON.stringify([base.cuotas, base.piezas]);
    const { varita } = base.servicios();
    const r = await varita.proponer(Q, 1);
    expect(JSON.stringify([base.cuotas, base.piezas])).toBe(antes);
    expect(r.puede).toBe(true);
    expect(r.yaOrdenado).toBe(false);
    expect(r.pagos.map((p) => [p.numero, p.monto, p.comprobante])).toEqual([
      [1, 1376000, 'calza'],
      [2, 1028000, 'calza'],
    ]);
    expect(r.pendientes).toEqual([]);
    expect(r.saldos).toEqual([
      expect.objectContaining({ amount: 122700, due_date: '2099-12-20' }),
    ]);
    expect(r.total).toBe(2526700);
  });

  it('aplicar: foto primero, una pieza por pago, el saldo en su fila, y el llenado no parte nada', async () => {
    const base = new Base();
    ejemplo(base);
    const { pagos, varita } = base.servicios();
    const llenado = jest.spyOn(pagos, 'rellenarCuotas');
    const { huella } = await varita.proponer(Q, 1);
    const r = await varita.aplicar(Q, huella, usuario);

    expect(r).toEqual({ ordenado: true, yaOrdenado: false, cuotas: 3 });
    expect(base.plan()).toEqual([
      [1, 1376000, '2026-12-01', 'Pago 1 · Transferencia', 'pagado'],
      [2, 1028000, '2026-12-01', 'Pago 2 · Transferencia', 'pagado'],
      [3, 122700, '2099-12-20', 'Saldo final', 'pendiente'],
    ]);
    // La cuota del saldo es la misma fila (c3) y conserva su nota.
    expect(base.cuotas.find((c) => c.id === 'c3')).toEqual(
      expect.objectContaining({ amount: 122700, notes: 'antes del evento' }),
    );
    // Cada pago en una sola pieza, la primera, con su comprobante.
    expect(
      base.piezas.map((p) => [p.id, p.payment_id, p.amount, p.pago_grupo]),
    ).toEqual([
      [1, 'c1', 1376000, 'A'],
      [3, 'c2', 1028000, 'B'],
    ]);
    expect(base.piezas[0].receipt_photo_url).toBe(
      'c1/payment-receipts/q/c1/a.jpg',
    );
    // La foto, con el plan de antes, se guardó antes de tocar nada.
    expect(base.fotos).toHaveLength(1);
    expect(
      base.ordenarRepo.guardarFoto.mock.invocationCallOrder[0],
    ).toBeLessThan(base.repo.moverPieza.mock.invocationCallOrder[0]);
    // El llenado del final no movió, ni creó, ni borró ninguna pieza.
    const plan: PlanDeLlenado = await (llenado.mock.results[0]
      .value as Promise<PlanDeLlenado>);
    expect(plan.actualizar).toEqual([]);
    expect(plan.insertar).toEqual([]);
    expect(plan.borrar).toEqual([]);
    expect(base.repo.createPaymentTransaction).not.toHaveBeenCalled();
    // Sin correo; la nota en el Seguimiento, firmada por quien apretó.
    expect(base.correo.sendEmail).not.toHaveBeenCalled();
    expect(base.bitacora.create).toHaveBeenCalledWith(
      usuario,
      expect.objectContaining({
        quotation_id: Q,
        note: expect.stringMatching(/^Se ordenaron los pagos/),
      }),
    );
  });

  it('aplicar dos veces: la segunda no toca nada', async () => {
    const base = new Base();
    ejemplo(base);
    const { varita } = base.servicios();
    await varita.aplicar(Q, (await varita.proponer(Q, 1)).huella, usuario);
    const despues = JSON.stringify([base.cuotas, base.piezas]);
    const segunda = await varita.proponer(Q, 1);
    expect(segunda.yaOrdenado).toBe(true);
    const r = await varita.aplicar(Q, segunda.huella, usuario);
    expect(r.yaOrdenado).toBe(true);
    expect(JSON.stringify([base.cuotas, base.piezas])).toBe(despues);
    expect(base.fotos).toHaveLength(1);
  });

  it('si el plan cambió entre proponer y aplicar: 409 y nada cambia', async () => {
    const base = new Base();
    ejemplo(base);
    const { varita } = base.servicios();
    const { huella } = await varita.proponer(Q, 1);
    base.piezas[3].amount = 183000;
    base.cuotas[2].amount = 305700;
    const antes = JSON.stringify([base.cuotas, base.piezas]);
    await expect(varita.aplicar(Q, huella, usuario)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(JSON.stringify([base.cuotas, base.piezas])).toBe(antes);
    expect(base.fotos).toHaveLength(0);
  });

  it('si la foto no se guarda, no se ordena', async () => {
    const base = new Base();
    ejemplo(base);
    base.fallarFoto = true;
    const { varita } = base.servicios();
    const antes = JSON.stringify([base.cuotas, base.piezas]);
    await expect(
      varita.aplicar(Q, (await varita.proponer(Q, 1)).huella, usuario),
    ).rejects.toThrow(/foto/);
    expect(JSON.stringify([base.cuotas, base.piezas])).toBe(antes);
  });

  it('más pagos que cuotas: nace la cuota, se mueven las piezas y se borra la que sobra', async () => {
    const base = new Base();
    base.cuotas = [
      {
        id: 'a',
        quotation_id: Q,
        payment_number: 1,
        amount: 500000,
        due_date: '2026-11-01',
        status: 'pagado',
        paid_date: null,
        payment_type: 'Cuota 1',
        notes: null,
      },
      {
        id: 'b',
        quotation_id: Q,
        payment_number: 2,
        amount: 500000,
        due_date: '2099-01-01',
        status: 'pendiente',
        paid_date: null,
        payment_type: 'Cuota 2',
        notes: null,
      },
    ];
    const pieza = (
      id: number,
      payment_id: string,
      amount: number,
      grupo: string,
      fecha: string,
    ): Pieza => ({
      id,
      payment_id,
      quotation_id: Q,
      amount,
      transaction_date: fecha,
      created_at: `${fecha}T00:00:00Z`,
      pago_grupo: grupo,
      payment_method: 'Efectivo',
      notes: null,
      receipt_photo_url: null,
    });
    base.piezas = [
      pieza(1, 'a', 200000, 'P1', '2026-10-01'),
      pieza(2, 'a', 200000, 'P2', '2026-10-05'),
      pieza(3, 'a', 100000, 'P3', '2026-10-09'),
      pieza(4, 'b', 50000, 'P3', '2026-10-09'),
    ];
    const { varita } = base.servicios('realizada', 1000000);
    await varita.aplicar(Q, (await varita.proponer(Q, 1)).huella, usuario);
    expect(base.plan()).toEqual([
      [1, 200000, '2026-10-01', 'Pago 1 · Efectivo', 'pagado'],
      [2, 200000, '2026-10-05', 'Pago 2 · Efectivo', 'pagado'],
      [3, 150000, '2026-10-09', 'Pago 3 · Efectivo', 'pagado'],
      [4, 450000, '2099-01-01', 'Cuota 2', 'pendiente'],
    ]);
    expect(base.piezas).toHaveLength(3);
    expect(base.cuotas.reduce((s, c) => s + c.amount, 0)).toBe(1000000);
  });

  it('en un evento anulado no se ordena', async () => {
    const base = new Base();
    ejemplo(base);
    const { varita } = base.servicios('cancelada');
    await expect(varita.proponer(Q, 1)).rejects.toThrow(/anulado/);
  });
});

/**
 * EL CASO 210 (producción, 10-12-2026): total $172.500; una transferencia
 * de $135.000 del 23-10-2025 cargada en dos registros ($131.250 y $3.750,
 * el mismo archivo subido dos veces) y otra de $37.500 del 14-12-2025. La
 * primera varita dejó 3 cuotas; lo real son 2 transferencias.
 */
function caso210(base: Base, ordenadoMal = false) {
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
  // Antes de la varita: 2 cuotas. Después de la primera varita: 3.
  base.cuotas = ordenadoMal
    ? [
        cuota('k1', 1, 131250, '2025-10-23', 'Pago 1 · Transferencia'),
        cuota('k2', 2, 3750, '2025-10-23', 'Pago 2 · Transferencia'),
        cuota('k3', 3, 37500, '2025-12-14', 'Pago 3 · Transferencia'),
      ]
    : [
        cuota('k1', 1, 131250, '2025-10-23', 'Abono'),
        cuota('k2', 2, 41250, '2025-12-20', 'Saldo'),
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
    created_at: `${fecha}T15:00:${id % 60}Z`,
    pago_grupo: grupo,
    payment_method: 'Transferencia',
    notes: null,
    receipt_photo_url: `c1/payment-receipts/${Q}/${archivo}`,
  });
  base.piezas = [
    pieza(185, 'k1', 131250, 'G185', '2025-10-23', 'a.jpg'),
    pieza(186, 'k2', 3750, 'G186', '2025-10-23', 'b.jpg'),
    pieza(
      284,
      ordenadoMal ? 'k3' : 'k2',
      37500,
      'G284',
      '2025-12-14',
      'c.jpeg',
    ),
  ];
  const leida = (archivo: string, monto: number, fecha: string) => ({
    ruta: `c1/payment-receipts/${Q}/${archivo}`,
    es_comprobante: true,
    monto,
    fecha,
    medio: 'Transferencia',
  });
  base.lecturas = [
    leida('a.jpg', 135000, '2025-10-23'),
    leida('b.jpg', 135000, '2025-10-23'),
    leida('c.jpeg', 37500, '2025-12-14'),
  ];
}

describe('La varita ordena por el comprobante leído (caso 210)', () => {
  it('propone 2 transferencias, no 3: junta los dos registros del mismo comprobante', async () => {
    const base = new Base();
    caso210(base);
    const { varita } = base.servicios('realizada', 172500);
    const r = await varita.proponer(Q, 1);
    expect(r.puede).toBe(true);
    expect(
      r.pagos.map((p) => [p.numero, p.monto, p.fecha, p.comprobante]),
    ).toEqual([
      [1, 135000, '2025-10-23', 'calza'],
      [2, 37500, '2025-12-14', 'calza'],
    ]);
    expect(r.saldos).toEqual([]);
    expect(r.avisos).toEqual([
      'Junta 2 registros ($131.250 + $3.750) en una transferencia de $135.000 del 23-10-2025: sus comprobantes dicen el mismo pago.',
    ]);
  });

  it('aplicar deja 2 cuotas pagadas ($135.000 y $37.500), una pieza por transferencia', async () => {
    const base = new Base();
    caso210(base);
    const { varita } = base.servicios('realizada', 172500);
    await varita.aplicar(Q, (await varita.proponer(Q, 1)).huella, usuario);
    expect(base.plan()).toEqual([
      [1, 135000, '2025-10-23', 'Pago 1 · Transferencia', 'pagado'],
      [2, 37500, '2025-12-14', 'Pago 2 · Transferencia', 'pagado'],
    ]);
    expect(base.piezas.map((p) => [p.id, p.amount])).toEqual([
      [185, 135000],
      [284, 37500],
    ]);
    // La foto guarda los 3 registros de antes, con sus comprobantes.
    expect((base.fotos[0] as { pagos: unknown[] }).pagos).toHaveLength(3);
  });

  it('el 210 tal como quedó en producción (3 cuotas) vuelve a 2 con la varita nueva', async () => {
    const base = new Base();
    caso210(base, true);
    const { varita } = base.servicios('realizada', 172500);
    const r = await varita.proponer(Q, 1);
    expect(r.yaOrdenado).toBe(false);
    await varita.aplicar(Q, r.huella, usuario);
    expect(base.plan()).toEqual([
      [1, 135000, '2025-10-23', 'Pago 1 · Transferencia', 'pagado'],
      [2, 37500, '2025-12-14', 'Pago 2 · Transferencia', 'pagado'],
    ]);
    expect(base.cuotas.reduce((s, c) => s + c.amount, 0)).toBe(172500);
    // Y una segunda vez ya no toca nada.
    expect((await varita.proponer(Q, 1)).yaOrdenado).toBe(true);
  });

  it('una transferencia sin comprobante: no ordena y pide cargarlo', async () => {
    const base = new Base();
    caso210(base);
    base.piezas[2].receipt_photo_url = null;
    const { varita } = base.servicios('realizada', 172500);
    const antes = JSON.stringify([base.cuotas, base.piezas]);
    const r = await varita.proponer(Q, 1);
    expect(r.puede).toBe(false);
    expect(r.motivo).toMatch(/necesita su comprobante/);
    expect(r.pendientes).toEqual([
      'Transferencia de $37.500 del 14-12-2025: no tiene comprobante. Cárgalo con «Rectificar» en ese pago.',
    ]);
    await expect(varita.aplicar(Q, r.huella, usuario)).rejects.toThrow(
      /no tiene comprobante/,
    );
    expect(JSON.stringify([base.cuotas, base.piezas])).toBe(antes);
    expect(base.fotos).toHaveLength(0);
  });

  it('caso 496: el comprobante cuyo archivo no está pide cargarlo de nuevo, no «vuelve a apretar»', async () => {
    const base = new Base();
    caso210(base);
    base.lecturas = base.lecturas.filter((l) => !l.ruta.endsWith('c.jpeg'));
    base.ordenarRepo.descargarComprobante.mockRejectedValue(
      new Error('Object not found'),
    );
    const { varita } = base.servicios('realizada', 172500);
    const r = await varita.proponer(Q, 1);
    expect(r.puede).toBe(false);
    expect(r.pendientes).toEqual([
      'Transferencia de $37.500 del 14-12-2025: su comprobante no se puede abrir (el archivo no está). Cárgalo de nuevo con «Rectificar» en ese pago.',
    ]);
    expect(base.lector.leer).not.toHaveBeenCalled();
    expect(base.ordenarRepo.guardarLectura).not.toHaveBeenCalled();
  });

  it('dos registros con el mismo comprobante que no suman lo leído: avisa y no ordena (no hay con qué saber cuál corregir)', async () => {
    const base = new Base();
    caso210(base);
    base.lecturas[0].monto = 140000;
    base.lecturas[1].monto = 140000;
    const { varita } = base.servicios('realizada', 172500);
    const r = await varita.proponer(Q, 1);
    expect(r.puede).toBe(false);
    expect(r.motivo).toMatch(/no calzan/);
    expect(r.pendientes[0]).toMatch(/el comprobante dice \$140\.000/);
  });
});

/**
 * El 413 tal como está en producción (total $2.526.700): tres
 * transferencias reales. Mayo: $1.271.219 + $104.781 = $1.376.000, cargado
 * y con comprobante del 07-05. Diciembre: $844.937 + $183.063 = $1.028.000
 * cargado el 02-12 con comprobante del 01-12. Y $122.700 del 10-12. La
 * varita frenaba solo por ese día de diferencia (Felipe: «Sí, que ordene
 * igual»).
 */
function caso413(base: Base) {
  const cuota = (
    id: string,
    n: number,
    amount: number,
    due_date: string,
  ): Cuota => ({
    id,
    quotation_id: Q,
    payment_number: n,
    amount,
    due_date,
    status: 'pagado',
    paid_date: due_date,
    payment_type: `Cuota ${n}`,
    notes: null,
  });
  base.cuotas = [
    cuota('k1', 1, 1376000, '2026-05-07'),
    cuota('k2', 2, 1028000, '2026-12-02'),
    cuota('k3', 3, 122700, '2026-12-10'),
  ];
  const pieza = (
    id: number,
    payment_id: string,
    amount: number,
    fecha: string,
    archivo: string,
  ): Pieza => ({
    id,
    payment_id,
    quotation_id: Q,
    amount,
    transaction_date: fecha,
    created_at: `${fecha}T15:00:${id % 60}Z`,
    pago_grupo: `G${id}`,
    payment_method: 'Transferencia',
    notes: null,
    receipt_photo_url: `c1/payment-receipts/${Q}/${archivo}`,
  });
  base.piezas = [
    pieza(501, 'k1', 1271219, '2026-05-07', 'm1.jpg'),
    pieza(502, 'k1', 104781, '2026-05-07', 'm2.jpg'),
    pieza(601, 'k2', 844937, '2026-12-02', 'd1.jpg'),
    pieza(602, 'k2', 183063, '2026-12-02', 'd2.jpg'),
    pieza(701, 'k3', 122700, '2026-12-10', 'e.jpg'),
  ];
  const leida = (archivo: string, monto: number, fecha: string) => ({
    ruta: `c1/payment-receipts/${Q}/${archivo}`,
    es_comprobante: true,
    monto,
    fecha,
    medio: 'Transferencia',
  });
  base.lecturas = [
    leida('m1.jpg', 1376000, '2026-05-07'),
    leida('m2.jpg', 1376000, '2026-05-07'),
    leida('d1.jpg', 1028000, '2026-12-01'),
    leida('d2.jpg', 1028000, '2026-12-01'),
    leida('e.jpg', 122700, '2026-12-10'),
  ];
}

describe('La fecha no frena si el monto calza (caso 413)', () => {
  it('propone 3 transferencias y avisa la fecha del comprobante', async () => {
    const base = new Base();
    caso413(base);
    const { varita } = base.servicios('realizada', 2526700);
    const r = await varita.proponer(Q, 1);
    expect(r.puede).toBe(true);
    expect(r.pendientes).toEqual([]);
    expect(
      r.pagos.map((p) => [p.numero, p.monto, p.fecha, p.comprobante]),
    ).toEqual([
      [1, 1376000, '2026-05-07', 'calza'],
      [2, 1028000, '2026-12-01', 'calza'],
      [3, 122700, '2026-12-10', 'calza'],
    ]);
    expect(r.avisos).toContain(
      'Pago 2 ($1.028.000): cargado el 02-12-2026, el comprobante dice 01-12-2026. La cuota queda con la fecha del comprobante.',
    );
  });

  it('aplicar: la cuota con la fecha del comprobante y la pieza con la cargada; la segunda vez no toca nada', async () => {
    const base = new Base();
    caso413(base);
    const { varita } = base.servicios('realizada', 2526700);
    await varita.aplicar(Q, (await varita.proponer(Q, 1)).huella, usuario);
    expect(base.plan()).toEqual([
      [1, 1376000, '2026-05-07', 'Pago 1 · Transferencia', 'pagado'],
      [2, 1028000, '2026-12-01', 'Pago 2 · Transferencia', 'pagado'],
      [3, 122700, '2026-12-10', 'Pago 3 · Transferencia', 'pagado'],
    ]);
    expect(
      base.piezas.map((p) => [p.id, p.amount, p.transaction_date]),
    ).toEqual([
      [501, 1376000, '2026-05-07'],
      [601, 1028000, '2026-12-02'],
      [701, 122700, '2026-12-10'],
    ]);
    expect(base.cuotas.reduce((s, c) => s + c.amount, 0)).toBe(2526700);
    expect((await varita.proponer(Q, 1)).yaOrdenado).toBe(true);
  });

  it('ordenado con la fecha cargada: deja de estar «ya ordenado» y la varita la corrige', async () => {
    const base = new Base();
    caso413(base);
    const { varita } = base.servicios('realizada', 2526700);
    await varita.aplicar(Q, (await varita.proponer(Q, 1)).huella, usuario);
    base.cuotas.find((c) => c.payment_number === 2)!.due_date = '2026-12-02';
    const r = await varita.proponer(Q, 1);
    expect(r.yaOrdenado).toBe(false);
    await varita.aplicar(Q, r.huella, usuario);
    expect(base.plan()[1]).toEqual([
      2,
      1028000,
      '2026-12-01',
      'Pago 2 · Transferencia',
      'pagado',
    ]);
  });

  it('el 210 sigue dando 2 cuotas', async () => {
    const base = new Base();
    caso210(base, true);
    const { varita } = base.servicios('realizada', 172500);
    await varita.aplicar(Q, (await varita.proponer(Q, 1)).huella, usuario);
    expect(base.plan()).toHaveLength(2);
  });
});

describe('Voucher con propina (Felipe, 11-12-2026, migración 245)', () => {
  it('un voucher leído antes de la 245 se vuelve a leer y se compara con el consumo, no con el total', async () => {
    const base = new Base();
    ejemplo(base);
    // Leído con la lectura vieja: guardó el total con la propina.
    base.lecturas[0] = {
      ...base.lecturas[0],
      medio: 'Tarjeta',
      monto: 1400000,
    };
    base.piezas[0].payment_method = 'Tarjeta';
    const { varita } = base.servicios();
    base.ordenarRepo.descargarComprobante.mockResolvedValue(Buffer.from('x'));
    base.lector.leer.mockResolvedValue({
      propuesta: {
        monto: 1376000,
        fecha: HOY_LEJANO,
        medio: 'Tarjeta',
        voucher: { propina: 24000, total: 1400000, tarjeta: 'Crédito' },
      },
      avisos: [],
    });
    const r = await varita.proponer(Q, 1);
    expect(base.lector.leer).toHaveBeenCalledTimes(1);
    expect(r.pagos[0]).toEqual(
      expect.objectContaining({ monto: 1376000, comprobante: 'calza' }),
    );
    expect(base.ordenarRepo.guardarLectura).toHaveBeenCalledWith(
      expect.objectContaining({
        monto: 1376000,
        propina: 24000,
        total: 1400000,
        tarjeta: 'Crédito',
      }),
    );
  });

  it('un voucher ya leído con la 245 no se vuelve a leer', async () => {
    const base = new Base();
    ejemplo(base);
    base.lecturas[0] = {
      ...base.lecturas[0],
      medio: 'Tarjeta',
      propina: 0,
      total: 1376000,
      tarjeta: 'Débito',
    };
    const { varita } = base.servicios();
    const r = await varita.proponer(Q, 1);
    expect(base.lector.leer).not.toHaveBeenCalled();
    expect(r.pagos[0].comprobante).toBe('calza');
  });
});

describe('El número de operación (caso 486, migración 248)', () => {
  const gemelos = () => {
    const base = new Base();
    ejemplo(base);
    // Los dos pagos del ejemplo, leídos antes de la 248 con igual monto y día.
    const [a, b] = base.lecturas;
    Object.assign(b, { monto: a.monto, fecha: a.fecha });
    base.ordenarRepo.descargarComprobante.mockResolvedValue(Buffer.from('x'));
    return base;
  };

  it('relee solo los que coinciden y guarda el número sin cambiar el monto', async () => {
    const base = gemelos();
    const monto = base.lecturas[0].monto;
    base.lector.leer.mockResolvedValue({
      propuesta: { monto: 1, fecha: '2020-01-01', medio: 'Transferencia' },
      avisos: [],
      operacion: '153115',
    });
    await base.servicios().varita.proponer(Q, 1);
    expect(base.lector.leer).toHaveBeenCalledTimes(2);
    expect(base.ordenarRepo.guardarLectura).toHaveBeenCalledWith(
      expect.objectContaining({ monto, operacion: '153115' }),
    );
  });

  it('si al releer falla, queda lo que ya se había leído', async () => {
    const base = gemelos();
    base.lector.leer.mockRejectedValue(new Error('la IA no responde'));
    await base.servicios().varita.proponer(Q, 1);
    expect(base.ordenarRepo.guardarLectura).not.toHaveBeenCalled();
  });
});

describe('El abono visto en el banco (casos 411, 481 y 552)', () => {
  it('lo rechazado antes se lee otra vez y, si ahora vale, ordena', async () => {
    const base = new Base();
    ejemplo(base);
    Object.assign(base.lecturas[0], {
      es_comprobante: false,
      monto: null,
      fecha: null,
      medio: null,
    });
    base.ordenarRepo.descargarComprobante.mockResolvedValue(Buffer.from('x'));
    base.lector.leer.mockResolvedValue({
      propuesta: {
        monto: 1376000,
        fecha: HOY_LEJANO,
        medio: 'Transferencia',
      },
      avisos: [],
    });
    const r = await base.servicios().varita.proponer(Q, 1);
    expect(base.lector.leer).toHaveBeenCalledTimes(1);
    expect(r.puede).toBe(true);
    expect(r.pagos[0].comprobante).toBe('calza');
  });

  it('si sigue sin parecer un comprobante, no ordena', async () => {
    const base = new Base();
    ejemplo(base);
    base.lecturas[0].es_comprobante = false;
    base.ordenarRepo.descargarComprobante.mockResolvedValue(Buffer.from('x'));
    base.lector.leer.mockResolvedValue({ propuesta: null, avisos: [] });
    const r = await base.servicios().varita.proponer(Q, 1);
    expect(r.puede).toBe(false);
    expect(JSON.stringify(r.pendientes)).toMatch(/no parece un comprobante/);
  });
});
