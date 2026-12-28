import type { ReservaDeAlohaApi } from '../aloha.client';
import { medioDelMetodo, pagoDeLaReserva, transaccionDelAviso } from '../pagos';

// EL PAGO DEL AVISO (doc 26 §6): qué pago de la reserva es y si pasa por la
// caja de recepción.

const reserva = (pagos: unknown[], campo = 'payments') =>
  ({ id: 'bk_1', [campo]: pagos }) as unknown as ReservaDeAlohaApi;

describe('el medio de la caja según el método de Aloha', () => {
  it.each([
    ['card', 'tarjeta'],
    ['CASH', 'efectivo'],
    ['bank_transfer', 'transferencia'],
    ['aloha', null],
    ['channel', null],
  ])('%s → %s', (metodo, medio) => {
    expect(medioDelMetodo(metodo)).toBe(medio);
  });
});

describe('el pago de la reserva', () => {
  it('lo encuentra con la forma medida en Aloha', () => {
    const r = reserva([
      {
        id: 'tx_0',
        direction: { value: 'in' },
        amount: { amount: 5 },
        method: 'aloha',
      },
      {
        id: 'tx_1',
        direction: { value: 'in' },
        amount: { amount: '91000.00' },
        method: { value: 'card' },
      },
    ]);
    expect(pagoDeLaReserva(r, 'tx_1')).toEqual({
      pago_id: 'tx_1',
      monto: 91000,
      metodo: 'card',
      medio: 'tarjeta',
    });
  });

  it('acepta la lista como transactions y el monto como número', () => {
    const r = reserva(
      [{ id: 'tx_2', amount: 41000, payment_method: 'cash' }],
      'transactions',
    );
    expect(pagoDeLaReserva(r, 'tx_2')?.medio).toBe('efectivo');
  });

  it('un pago en dólares no entra a la caja como pesos (doc 26 §4.3)', () => {
    const r = {
      ...reserva([
        {
          id: 'tx_5',
          amount: { amount: '110.59', currency: 'USD' },
          method: 'card',
        },
        {
          id: 'tx_6',
          amount: { amount: '130000', currency: 'CLP' },
          method: 'card',
        },
        { id: 'tx_7', amount: '110.59', method: 'card' },
      ]),
      currency: 'USD',
    };
    expect(pagoDeLaReserva(r, 'tx_5')).toBeNull();
    expect(pagoDeLaReserva(r, 'tx_6')?.monto).toBe(130000);
    expect(pagoDeLaReserva(r, 'tx_7')).toBeNull();
  });

  it('un reembolso o un pago en cero no es cobro', () => {
    const r = reserva([
      { id: 'tx_3', direction: 'out', amount: 1000, method: 'card' },
      { id: 'tx_4', amount: 0, method: 'card' },
    ]);
    expect(pagoDeLaReserva(r, 'tx_3')).toBeNull();
    expect(pagoDeLaReserva(r, 'tx_4')).toBeNull();
  });

  it('si la reserva no trae el pago, nada', () => {
    expect(pagoDeLaReserva(reserva([]), 'tx_9')).toBeNull();
    expect(
      pagoDeLaReserva({ id: 'x' } as unknown as ReservaDeAlohaApi, 'tx_9'),
    ).toBeNull();
  });
});

describe('el transaction_id del aviso', () => {
  it('lo lee de data', () => {
    expect(
      transaccionDelAviso(
        '{"type":"booking.payment_registered","data":{"transaction_id":"tx_1"}}',
      ),
    ).toBe('tx_1');
  });
  it('cuerpo roto o sin id: nada', () => {
    expect(transaccionDelAviso('no es json')).toBeNull();
    expect(transaccionDelAviso('{"data":{}}')).toBeNull();
  });
});
