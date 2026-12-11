import { PinoLogger } from 'nestjs-pino';
import { EmailService } from 'src/email/email.service';
import { QuotationsRepository } from 'src/quotations/quotations.repository';
import { QuotationsService } from 'src/quotations/quotations.service';
import { mockPinoLogger } from '../../testing/mocks';
import { PaymentsRepository } from '../payments.repository';
import { PaymentsService } from '../payments.service';

/**
 * QUIÉN REGISTRÓ CADA PAGO (Felipe, 10-12-2026: «Sí, guardarlo»).
 *
 * `payment_transactions.created_by` existía desde el primer día y nadie
 * lo escribía. Ahora lo escribe el motor con el usuario de la sesión, lo
 * heredan las piezas en que se reparte el pago y la pantalla recibe el
 * nombre, no el id.
 */

type Pieza = {
  id: number;
  payment_id: string;
  quotation_id: string;
  amount: number;
  created_at: string;
  pago_grupo: string;
  created_by?: string;
};

const Q = 'q1';
const CAMILA = 'usuario-camila';

const armar = () => {
  const cuotas = [1, 2].map((n) => ({
    id: `c${n}`,
    quotation_id: Q,
    payment_number: n,
    amount: 100000,
    due_date: '2099-12-01',
    status: 'pendiente',
    paid_date: null as string | null,
  }));
  let piezas: Pieza[] = [];
  let siguiente = 1;
  const ok = <T>(data: T) => Promise.resolve({ data, error: null });
  const conPiezas = () =>
    cuotas.map((c) => ({
      ...c,
      payment_transactions: piezas
        .filter((p) => p.payment_id === c.id)
        .map((p) => ({ ...p })),
    }));
  const repo = {
    // Sin reembolsos ni adicionales: ninguna plata queda fuera de las cuotas.
    cuentaDelEvento: jest.fn(() =>
      Promise.resolve({
        total: 0,
        cancelada: false,
        reembolsos: 0,
        adicional: 0,
      }),
    ),
    findAllPaymentsFromQuotation: jest.fn(() => ok(conPiezas())),
    findAllPaymentsWithTransactions: jest.fn(() => ok(conPiezas())),
    nombresDeQuienesRegistraron: jest.fn(() =>
      Promise.resolve(new Map([[CAMILA, 'Camila Soto']])),
    ),
    updatePayment: jest.fn((id: string, cambio: object) => {
      Object.assign(cuotas.find((c) => c.id === id)!, cambio);
      return ok(null);
    }),
    createPaymentTransaction: jest.fn((p: Partial<Pieza>) => {
      piezas.push({
        created_at: `2026-12-10T12:00:0${siguiente}Z`,
        pago_grupo: `grupo-${siguiente}`,
        ...p,
        id: siguiente++,
      } as Pieza);
      return ok(null);
    }),
    moverPieza: jest.fn((id: number, c: object) => {
      Object.assign(piezas.find((p) => p.id === id)!, c);
      return ok(null);
    }),
    removeTransactionsByIds: jest.fn((ids: number[]) => {
      piezas = piezas.filter((p) => !ids.includes(p.id));
      return ok(null);
    }),
  };
  const servicio = new PaymentsService(
    repo as unknown as PaymentsRepository,
    {} as QuotationsRepository,
    {
      findOne: jest.fn().mockResolvedValue({ data: null }),
    } as unknown as QuotationsService,
    { sendEmail: jest.fn() } as unknown as EmailService,
    mockPinoLogger() as unknown as PinoLogger,
  );
  const pagar = (amount: number, quien?: string) =>
    servicio.createOverflowPaymentTransaction(
      {
        quotation_id: Q,
        amount,
        payment_method: 'Transferencia',
        transaction_date: '2026-12-10',
      },
      1,
      quien,
    );
  return { servicio, repo, pagar, piezas: () => piezas };
};

describe('quién registró cada pago', () => {
  it('el pago queda con el usuario de la sesión', async () => {
    const t = armar();
    await t.pagar(50000, CAMILA);
    expect(t.piezas()).toHaveLength(1);
    expect(t.piezas()[0].created_by).toBe(CAMILA);
  });

  it('un pago repartido en dos cuotas: las dos piezas son de la misma persona', async () => {
    const t = armar();
    await t.pagar(150000, CAMILA);
    expect(t.piezas()).toHaveLength(2);
    expect(t.piezas().map((p) => p.created_by)).toEqual([CAMILA, CAMILA]);
  });

  it('sin usuario no se inventa nadie: el campo no viaja', async () => {
    const t = armar();
    await t.pagar(50000);
    expect(t.piezas()[0]).not.toHaveProperty('created_by');
  });

  it('la puerta de la cuota (y el portal) pasa el usuario igual', async () => {
    const t = armar();
    await t.servicio.createPaymentTransaction(
      {
        payment_id: 'c1',
        quotation_id: Q,
        amount: 50000,
        payment_method: 'Transferencia',
        transaction_date: '2026-12-10',
      },
      1,
      CAMILA,
    );
    expect(t.piezas()[0].created_by).toBe(CAMILA);
  });

  it('la pantalla recibe el nombre; lo anterior queda sin nombre', async () => {
    const t = armar();
    await t.pagar(50000, CAMILA);
    await t.pagar(20000);
    const pagos = await t.servicio.findAllPaymentsWithTransactions(1);
    const todas = pagos.flatMap((p) => p.transactions);
    expect(todas.map((x) => x.registrado_por)).toEqual(['Camila Soto', null]);
    // Los nombres se piden una vez, solo a la empresa de la sesión.
    expect(t.repo.nombresDeQuienesRegistraron).toHaveBeenCalledWith(
      [CAMILA],
      1,
    );
  });
});
