import { sinAperturaDeClay } from '../apertura';

const asiento = (titulo: string | null) => [
  'id',
  1,
  '2027-01-01',
  'free',
  titulo,
];

describe('la carga de Clay, sin su asiento de apertura', () => {
  it('saca el de Clay, que repite los saldos', () => {
    const venta = asiento('Factura de venta N° 439');
    expect(
      sinAperturaDeClay([
        asiento('Asiento de apertura para el año 2027'),
        venta,
      ]),
    ).toEqual([venta]);
  });

  it('deja los que solo nombran una apertura', () => {
    const otros = [
      asiento('Apertura: facturas 2025 por cobrar'),
      asiento('Nota de crédito (apertura 5481)'),
      asiento(null),
    ];
    expect(sinAperturaDeClay(otros)).toEqual(otros);
  });
});
