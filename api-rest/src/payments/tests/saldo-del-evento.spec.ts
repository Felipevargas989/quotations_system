import { plataFueraDeLasCuotas, saldoDelEvento } from '../saldo-del-evento';

// EL SALDO DEL EVENTO, UNA SOLA CUENTA (doc 14 «Pagaron de más», puntos 9 y
// 10; Felipe, 11-12-2026): el adicional cobrado es parte íntegra del evento.
// Caso 353 (copia #496 del laboratorio): cotización $1.814.100.

describe('saldoDelEvento', () => {
  it('con un adicional de $50.000: precio $1.864.100, saldo $0 y 100 %', () => {
    expect(
      saldoDelEvento({
        total: 1814100,
        pagado: 1901450,
        reembolsado: 37350,
        adicional: 50000,
      }),
    ).toEqual({
      precio: 1864100,
      neto: 1864100,
      saldo: 0,
      porcentaje: 100,
      cubreLaCotizacion: 1814100,
    });
  });

  it('sin adicional, la cuenta de siempre: pagado menos reembolsado', () => {
    expect(
      saldoDelEvento({
        total: 1814100,
        pagado: 925750,
        reembolsado: 0,
        adicional: 0,
      }),
    ).toMatchObject({ neto: 925750, saldo: 888350, porcentaje: 51 });
  });

  it('lo que sobra sin decidir sigue saliendo negativo', () => {
    expect(
      saldoDelEvento({
        total: 1814100,
        pagado: 1851450,
        reembolsado: 0,
        adicional: 0,
      }).saldo,
    ).toBe(-37350);
  });

  it('anulado y devuelto todo, adicional incluido: pagado $0 y 0 %, nunca negativo', () => {
    expect(
      saldoDelEvento({
        total: 1814100,
        pagado: 1901450,
        reembolsado: 1901450,
        adicional: 50000,
      }),
    ).toMatchObject({ neto: 0, porcentaje: 0, saldo: 1864100 });
  });

  it('al bajar el total, lo que sobra es lo pagado menos el nuevo precio', () => {
    // La cotización baja a $1.514.100: sobran $300.000, no $350.000.
    expect(
      -saldoDelEvento({
        total: 1514100,
        pagado: 1901450,
        reembolsado: 37350,
        adicional: 50000,
      }).saldo,
    ).toBe(300000);
  });

  it('precio cero no divide por cero y tolera números en texto', () => {
    expect(
      saldoDelEvento({
        total: 0,
        pagado: '100' as unknown as number,
        reembolsado: 0,
        adicional: 0,
      }),
    ).toMatchObject({ neto: 100, saldo: -100, porcentaje: 0 });
  });
});

// LA PLATA QUE YA NO ES DE LAS CUOTAS (revisión del 11-12-2026, falla 2).
describe('plataFueraDeLasCuotas', () => {
  it('el adicional y lo devuelto quedan fuera de las cuotas', () => {
    expect(
      plataFueraDeLasCuotas({
        cuotas: 1814100,
        total: 1814100,
        reembolsos: 37350,
        adicional: 50000,
      }),
    ).toBe(87350);
  });

  it('la rebaja antigua: el reembolso ya está dentro de las cuotas', () => {
    expect(
      plataFueraDeLasCuotas({
        cuotas: 100000,
        total: 80000,
        reembolsos: 20000,
        adicional: 0,
      }),
    ).toBe(0);
  });

  it('anulado: lo pagado es el 100 % y nada queda fuera', () => {
    expect(
      plataFueraDeLasCuotas({
        cuotas: 80000,
        total: 100000,
        reembolsos: 80000,
        adicional: 0,
        cancelada: true,
      }),
    ).toBe(0);
  });
});
