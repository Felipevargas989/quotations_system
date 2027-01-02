import {
  armarCuenta,
  type DocumentoDeLaCuenta,
  type EventoDeLaCuenta,
} from '../cuenta-del-cliente/cuenta';

let siguiente = 1;
const doc = (
  folio: number,
  total: number,
  fecha: string,
  mas: Partial<DocumentoDeLaCuenta> = {},
): DocumentoDeLaCuenta => ({
  id: siguiente++,
  tipo: 33,
  folio,
  estado: 'emitido',
  total,
  fecha_emision: fecha,
  modifica_id: null,
  codigo_referencia: null,
  quotation_id: 'e1',
  razon_social: 'Empresa de prueba',
  vencimiento: null,
  ...mas,
});
const anula = (d: DocumentoDeLaCuenta, folio: number) =>
  doc(folio, d.total, d.fecha_emision ?? '', {
    tipo: 61,
    modifica_id: d.id,
    codigo_referencia: 1,
  });
const evento = (
  pagadas: number[],
  impagas: number[],
  mas: Partial<EventoDeLaCuenta> = {},
): EventoDeLaCuenta => ({
  id: 'e1',
  numero: 1,
  tipo: 'Paseo fin de año',
  fecha: '2026-12-20',
  cuotas: [
    ...pagadas.map((monto) => ({
      monto,
      estado: 'pagado',
      vence: '2026-12-01',
      abonos: [monto],
    })),
    ...impagas.map((monto) => ({
      monto,
      estado: 'vencido',
      vence: '2026-12-24',
      abonos: [],
    })),
  ],
  ...mas,
});
const resumen = (c: ReturnType<typeof armarCuenta>) => ({
  debe: c.debe,
  con: c.con_factura,
  sin: c.sin_factura,
  pendientes: c.pendientes.map((p) => [
    p.clase === 'documento' ? p.folio : p.clase,
    p.debe,
  ]),
  pagadas: c.pagadas.map((d) => d.folio),
  anuladas: c.anuladas.map((d) => [d.folio, d.nota]),
});

describe('La cuenta del cliente (doc 19 §9.97)', () => {
  it('lo facturado ya está pagado y el resto no tiene factura', () => {
    const c = armarCuenta(
      [evento([5000000, 1585500], [15684500])],
      [doc(405, 6585500, '2026-12-01')],
    );
    expect(resumen(c)).toEqual({
      debe: 15684500,
      con: 0,
      sin: 15684500,
      pendientes: [['sin_factura', 15684500]],
      pagadas: [405],
      anuladas: [],
    });
    expect(c.pendientes[0].vence).toBe('2026-12-24');
  });

  it('dos RUT en un evento, con facturas anuladas: quedan las dos últimas', () => {
    const a = doc(406, 2805759, '2026-12-01');
    const b = doc(407, 2599258, '2026-12-01');
    const c = armarCuenta(
      [evento([2640600, 3255800], [3108800])],
      [
        doc(386, 2805800, '2026-11-08'),
        doc(387, 2640600, '2026-11-08'),
        doc(388, 450000, '2026-11-30'),
        a,
        b,
        anula(a, 123),
        anula(b, 124),
        doc(418, 1389300, '2026-12-11', { vencimiento: '2027-01-10' }),
        doc(417, 1719500, '2026-12-11', { vencimiento: '2027-01-10' }),
      ],
    );
    expect(resumen(c)).toEqual({
      debe: 3108800,
      con: 3108800,
      sin: 0,
      pendientes: [
        [417, 1719500],
        [418, 1389300],
      ],
      pagadas: [388, 387, 386],
      anuladas: [
        [407, 124],
        [406, 123],
      ],
    });
    expect(c.pendientes[0].vence).toBe('2027-01-10');
  });

  it('factura una parte y no paga nada: una parte con factura y otra sin', () => {
    const c = armarCuenta(
      [evento([], [2386500])],
      [doc(430, 950000, '2026-12-20')],
    );
    expect(resumen(c)).toMatchObject({
      con: 950000,
      sin: 1436500,
      pendientes: [
        ['sin_factura', 1436500],
        [430, 950000],
      ],
    });
  });

  it('un abono salda la factura de su mismo monto, aunque sea la más nueva', () => {
    const c = armarCuenta(
      [evento([700], [300])],
      [doc(1, 300, '2026-11-01'), doc(2, 700, '2026-12-01')],
    );
    expect(resumen(c)).toMatchObject({
      pendientes: [[1, 300]],
      pagadas: [2],
    });
  });

  it('una cuota a medio pagar debe solo su saldo, y la factura también', () => {
    const c = armarCuenta(
      [
        evento([], [], {
          cuotas: [
            { monto: 1000, estado: 'vencido', vence: null, abonos: [400] },
          ],
        }),
      ],
      [doc(9, 1000, '2026-12-01')],
    );
    expect(resumen(c)).toMatchObject({
      debe: 600,
      con: 600,
      sin: 0,
      pendientes: [[9, 600]],
    });
  });

  it('pagado antes de tener abonos, y lo facturado con $1 de redondeo', () => {
    const c = armarCuenta(
      [
        evento([], [], {
          cuotas: [
            { monto: 640900, estado: 'pagado', vence: null, abonos: [] },
          ],
        }),
      ],
      [doc(9, 640901, '2026-12-01')],
    );
    expect(resumen(c)).toMatchObject({ debe: 0, con: 0, pagadas: [9] });
  });

  it('lo facturado fuera de Eventia no sale como «sin factura»', () => {
    const c = armarCuenta([evento([], [500])], [], new Set(['e1']));
    expect(resumen(c)).toMatchObject({
      con: 500,
      sin: 0,
      pendientes: [['facturado_fuera', 500]],
    });
  });

  it('una factura sin evento va aparte y no suma a la deuda', () => {
    const c = armarCuenta(
      [],
      [doc(396, 1257001, '2026-11-23', { quotation_id: null })],
    );
    expect(c.sin_evento.map((d) => d.folio)).toEqual([396]);
    expect(c.debe).toBe(0);
  });
});
