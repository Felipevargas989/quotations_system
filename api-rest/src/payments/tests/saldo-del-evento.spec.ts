import { saldoDelEvento } from '../saldo-del-evento';

// EL SALDO DEL EVENTO, UNA SOLA CUENTA (doc 14 «Pagaron de más», punto 9;
// Felipe, 11-12-2026): lo cobrado como adicional no es saldo a favor del
// cliente. Caso 353 (copia #496 del laboratorio): total $1.814.100.

describe('saldoDelEvento', () => {
  it('con un adicional de $50.000: saldo $0 y 100 %, no $-50.000 y 103 %', () => {
    expect(
      saldoDelEvento({
        total: 1814100,
        pagado: 1901450,
        reembolsado: 37350,
        adicional: 50000,
      }),
    ).toEqual({ neto: 1814100, saldo: 0, porcentaje: 100 });
  });

  it('sin adicional, la cuenta de siempre: pagado menos reembolsado', () => {
    expect(
      saldoDelEvento({
        total: 1814100,
        pagado: 925750,
        reembolsado: 0,
        adicional: 0,
      }),
    ).toEqual({ neto: 925750, saldo: 888350, porcentaje: 51 });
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

  it('total cero no divide por cero y tolera números en texto', () => {
    expect(
      saldoDelEvento({
        total: 0,
        pagado: '100' as unknown as number,
        reembolsado: 0,
        adicional: 0,
      }),
    ).toEqual({ neto: 100, saldo: -100, porcentaje: 0 });
  });
});
