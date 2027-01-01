import { aprender, cruzarSolos, type LoPropio } from '../automatico';
import type { FacturaPorPagar, MovimientoPendiente } from '../propuesta';

const mov = (
  id: number,
  monto: number,
  d: Partial<MovimientoPendiente> = {},
): MovimientoPendiente => ({
  id,
  banco: 'Santander',
  fecha: '2026-12-20',
  glosa: 'Transf a Uno',
  monto,
  contraparte_rut: null,
  en_espera: false,
  falta: Math.abs(monto),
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
  proveedor: 'Ferretería El Roble SpA',
  fecha: '2026-12-19',
  total: saldo,
  saldo,
  ...d,
});
const casa: LoPropio = {
  rut: '77000000-5',
  nombre: 'Valle del Sol Quillón',
  vistos: new Map(),
  deshechos: new Set(),
};
const con = (
  m: MovimientoPendiente[],
  f: FacturaPorPagar[] = [],
  p: Partial<LoPropio> = {},
) =>
  cruzarSolos(m, f, { ...casa, ...p }).map((c) => [
    c.movimiento,
    c.clase,
    c.facturas,
  ]);

describe('lo que se cruza solo', () => {
  const uno = { contraparte_rut: '76000000-1' };
  const tarjeta = { glosa: 'Compra EL ROBLE QUILLON' };

  it('mismo RUT y mismo monto, también si el RUT viene en la glosa', () => {
    expect(con([mov(1, -5000, uno)], [factura(9, 5000)])).toEqual([
      [1, 'factura', [9]],
    ]);
    expect(
      con(
        [mov(1, -5000, { glosa: 'Transf.Internet a 76.000.000-1' })],
        [factura(9, 5000)],
      ),
    ).toEqual([[1, 'factura', [9]]]);
  });
  it('varias que suman justo, o una con $20 o menos de diferencia', () => {
    expect(
      con([mov(1, -5000, uno)], [factura(8, 2000), factura(9, 3000)]),
    ).toEqual([[1, 'factura', [8, 9]]]);
    expect(con([mov(1, -5000, uno)], [factura(9, 5001)])).toHaveLength(1);
    expect(con([mov(1, -5000, uno)], [factura(9, 5021)])).toEqual([]);
  });
  it('calla con dos facturas iguales o con dos pagos iguales', () => {
    expect(
      con([mov(1, -5000, uno)], [factura(8, 5000), factura(9, 5000)]),
    ).toEqual([]);
    expect(
      con([mov(1, -5000, uno), mov(2, -5000, uno)], [factura(9, 5000)]),
    ).toEqual([]);
  });
  it('no toca lo que está en espera, a medias o alguien deshizo', () => {
    const f = [factura(9, 5000)];
    expect(con([mov(1, -5000, { ...uno, en_espera: true })], f)).toEqual([]);
    expect(con([mov(1, -9000, { ...uno, falta: 5000 })], f)).toEqual([]);
    expect(con([mov(1, -5000, uno)], f, { deshechos: new Set([1]) })).toEqual(
      [],
    );
  });
  it('tarjeta: el comercio tiene que llamarse como el proveedor', () => {
    const f = [factura(9, 5000)];
    expect(con([mov(1, -5000, tarjeta)], f)).toHaveLength(1);
    expect(con([mov(1, -5000, { glosa: 'Compra COPEC' })], f)).toEqual([]);
    expect(
      con([mov(1, -5000, { glosa: 'Compra MERPAGO*MERCADOLI' })], f),
    ).toHaveLength(1);
  });
  it('un pago con otro RUT no se cruza solo por el monto', () => {
    expect(
      con(
        [mov(1, -5000, { contraparte_rut: '11111111-1' })],
        [factura(9, 5000)],
      ),
    ).toEqual([]);
  });
  it('aprende desde la segunda vez, y nunca de una persona', () => {
    const visto = (glosa: string, rut: string | null, veces: number) =>
      aprender([
        { glosa, contraparte_rut: rut, rut_emisor: '76000000-1', veces },
      ]);
    const copec = [mov(1, -5000, { glosa: 'Pago: Copec Asistido' })];
    const f = [factura(9, 5000)];
    expect(
      con(copec, f, { vistos: visto('Compra COPEC ASISTIDO', null, 2) }),
    ).toHaveLength(1);
    expect(
      con(copec, f, { vistos: visto('Compra COPEC ASISTIDO', null, 1) }),
    ).toEqual([]);
    const persona = { contraparte_rut: '11111111-1' };
    expect(
      con([mov(1, -5000, persona)], f, {
        vistos: visto('Transf', '11111111-1', 9),
      }),
    ).toEqual([]);
  });
  it('tarjetas, Previred y traspasos entre bancos propios', () => {
    expect(
      con([
        mov(1, 9000, { glosa: '22/12/26 CIERRE ABONO GETNET' }),
        mov(2, -7000, { glosa: 'PAGO EN LINEA PREVIRED' }),
        mov(3, -4000, { contraparte_rut: '77000000-5' }),
        mov(4, 4000, {
          banco: 'Banco de Chile',
          glosa: 'Traspaso De: Valle Del Sol Quillon Spa',
        }),
      ]),
    ).toEqual([
      [1, 'cliente', []],
      [2, 'sin_factura', []],
      [3, 'traspaso', []],
      [4, 'traspaso', []],
    ]);
  });
  it('un traspaso sin su par queda para la persona', () => {
    expect(con([mov(3, -4000, { contraparte_rut: '77000000-5' })])).toEqual([]);
  });
});
