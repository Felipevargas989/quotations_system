import {
  proponer,
  type FacturaPorPagar,
  type MovimientoPendiente,
} from '../propuesta';

const pago = (d: Partial<MovimientoPendiente> = {}): MovimientoPendiente => ({
  id: 1,
  banco: 'Santander',
  fecha: '2026-12-20',
  glosa: 'Transf',
  monto: -100_000,
  contraparte_rut: '76000000-1',
  en_espera: false,
  falta: 100_000,
  cruces: [],
  ...d,
});
const factura = (
  id: number,
  saldo: number,
  d: Partial<FacturaPorPagar> = {},
): FacturaPorPagar => ({
  id,
  folio: id,
  tipo: 33,
  rut: '76000000-1',
  proveedor: 'Uno SpA',
  fecha: '2026-12-15',
  total: saldo,
  saldo,
  ...d,
});
const ids = (p: ReturnType<typeof proponer>) => p?.facturas.map((f) => f.id);

describe('con qué calza un pago', () => {
  it('mismo proveedor y mismo monto', () => {
    expect(
      ids(proponer(pago(), [factura(1, 100_000), factura(2, 5_000)])),
    ).toEqual([1]);
  });
  it('con dos iguales calla', () => {
    expect(
      proponer(pago(), [factura(1, 100_000), factura(2, 100_000)]),
    ).toBeNull();
  });
  it('a una persona no le ofrece la factura de otro', () => {
    const a = pago({
      glosa: 'Transf.Internet a 16.000.000-5',
      contraparte_rut: null,
    });
    expect(proponer(a, [factura(1, 100_000)])).toBeNull();
    expect(
      ids(proponer(a, [factura(1, 100_000, { rut: '16000000-5' })])),
    ).toEqual([1]);
  });
  it('varias facturas que suman justo', () => {
    const f = [factura(1, 60_000), factura(2, 40_000), factura(3, 7_000)];
    expect(ids(proponer(pago(), f))).toEqual([1, 2]);
  });
  it('dos combinaciones posibles: calla', () => {
    const f = [60, 40, 70, 30].map((n, i) => factura(i + 1, n * 1000));
    expect(proponer(pago(), f)).toBeNull();
  });
  it('sin RUT en el banco, por el monto si es la única', () => {
    const p = pago({ contraparte_rut: null });
    const r = proponer(p, [factura(1, 100_002)]);
    expect(ids(r)).toEqual([1]);
    expect(r?.por).toContain('revísalo');
    expect(proponer(p, [factura(1, 100_002), factura(2, 99_990)])).toBeNull();
  });
  it('una factura vieja o muy posterior no calza', () => {
    const p = pago({ contraparte_rut: null });
    expect(
      proponer(p, [factura(1, 100_000, { fecha: '2026-08-01' })]),
    ).toBeNull();
    expect(
      proponer(p, [factura(1, 100_000, { fecha: '2027-02-15' })]),
    ).toBeNull();
  });
  it('calza con lo que falta, no con el total', () => {
    const p = pago({ monto: -300_000, falta: 100_000 });
    expect(
      ids(
        proponer(p, [factura(1, 300_000, { rut: '1-9' }), factura(2, 100_000)]),
      ),
    ).toEqual([2]);
  });
  it('un depósito no paga facturas', () => {
    expect(
      proponer(pago({ monto: 100_000 }), [factura(1, 100_000)]),
    ).toBeNull();
  });
  it('mismo proveedor por otro monto: lo ofrece a medias', () => {
    expect(proponer(pago(), [factura(1, 95_000)])?.por).toContain('a medias');
  });
});
