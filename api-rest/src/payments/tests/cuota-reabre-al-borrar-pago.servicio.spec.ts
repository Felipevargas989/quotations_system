import { PinoLogger } from 'nestjs-pino';
import { EmailService } from 'src/email/email.service';
import { QuotationsRepository } from 'src/quotations/quotations.repository';
import { QuotationsService } from 'src/quotations/quotations.service';
import { SupabaseService } from 'src/supabase/supabase.service';
import { mockPinoLogger } from '../../testing/mocks';
import { PaymentsRepository } from '../payments.repository';
import { PaymentsService } from '../payments.service';

/**
 * UNA CUOTA QUE PIERDE SUS PIEZAS VUELVE A ESTAR VIVA (caso 407, CCU,
 * producción, 11-12-2026).
 *
 * Felipe borró el único pago de la cuota 1 para cargarlo de nuevo. La
 * cuota tenía un `paid_date` de una carga de datos y quedó pagada, con esa
 * fecha y sin piezas: igualita a una «pagada por fuera», que el llenado
 * no toca nunca. Al registrar el pago otra vez, entró entero a la cuota 2.
 *
 * Las dos escrituras que sacan piezas de una cuota (`moverPieza` y
 * `removeTransactionsByIds`) corren aquí de verdad, sobre una base en
 * memoria; el servicio, encima de ellas.
 */

type Fila = Record<string, unknown>;

/** Lo justo de Supabase para esas dos escrituras: select, update y
 *  delete con eq, in y not(..., 'is', null). */
const baseEnMemoria = (tablas: Record<string, Fila[]>) => {
  const desde = (tabla: string) => {
    let accion: 'select' | 'update' | 'delete' = 'select';
    let cambio: Fila = {};
    const filtros: ((f: Fila) => boolean)[] = [];
    const q = {
      select: () => q,
      update: (c: Fila) => ((accion = 'update'), (cambio = c), q),
      delete: () => ((accion = 'delete'), q),
      eq: (c: string, v: unknown) => (filtros.push((f) => f[c] === v), q),
      in: (c: string, vs: unknown[]) => (
        filtros.push((f) => vs.includes(f[c])),
        q
      ),
      not: (c: string, op: string, v: unknown) => {
        if (op !== 'is' || v !== null)
          throw new Error(`not ${op} ${String(v)}`);
        filtros.push((f) => f[c] !== null && f[c] !== undefined);
        return q;
      },
      then: (resolver: (r: { data: Fila[]; error: null }) => void) => {
        const calza = (f: Fila) => filtros.every((p) => p(f));
        const filas = tablas[tabla];
        if (accion === 'update')
          filas.filter(calza).forEach((f) => Object.assign(f, cambio));
        if (accion === 'delete') tablas[tabla] = filas.filter((f) => !calza(f));
        resolver({
          data: filas.filter(calza).map((f) => ({ ...f })),
          error: null,
        });
      },
    };
    return q;
  };
  return { client: { from: desde } } as unknown as SupabaseService;
};

const Q = 'q407';
const FUTURO = '2099-12-01';

const armar = (cuotas: Fila[], piezas: Fila[]) => {
  const tablas = { payments: cuotas, payment_transactions: piezas };
  const real = new PaymentsRepository(
    baseEnMemoria(tablas),
    mockPinoLogger() as unknown as PinoLogger,
  );
  let siguiente = 100;
  const ok = <T>(data: T) => Promise.resolve({ data, error: null });
  const conPiezas = (c: Fila) => ({
    ...c,
    payment_transactions: tablas.payment_transactions
      .filter((p) => p.payment_id === c.id)
      .map((p) => ({ ...p })),
  });
  const repo = {
    moverPieza: real.moverPieza.bind(real),
    removeTransactionsByIds: real.removeTransactionsByIds.bind(real),
    findAllPaymentsFromQuotation: jest.fn(() =>
      ok(
        [...tablas.payments]
          .sort((a, b) => Number(a.payment_number) - Number(b.payment_number))
          .map(conPiezas),
      ),
    ),
    findPaymentById: jest.fn((id: string) =>
      ok(tablas.payments.find((c) => c.id === id) ?? null),
    ),
    findPaymentTransactionById: jest.fn((id: number) =>
      ok(tablas.payment_transactions.find((p) => p.id === Number(id)) ?? null),
    ),
    findTransactionsByGroup: jest.fn((g: string) =>
      ok(tablas.payment_transactions.filter((p) => p.pago_grupo === g)),
    ),
    updatePayment: jest.fn((id: string, c: Fila) => {
      Object.assign(tablas.payments.find((x) => x.id === id)!, c);
      return ok(null);
    }),
    updatePaymentTransaction: jest.fn((id: number, c: Fila) => {
      Object.assign(
        tablas.payment_transactions.find((p) => p.id === Number(id))!,
        c,
      );
      return ok(null);
    }),
    createPaymentTransaction: jest.fn((p: Fila) => {
      tablas.payment_transactions.push({
        created_at: `2026-12-11T12:00:${siguiente}Z`,
        pago_grupo: `grupo-${siguiente}`,
        ...p,
        id: siguiente++,
      });
      return ok(null);
    }),
    cuentaDelEvento: jest.fn(() =>
      Promise.resolve({
        total: tablas.payments.reduce((s, c) => s + Number(c.amount), 0),
        cancelada: false,
        reembolsos: 0,
        adicional: 0,
      }),
    ),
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
  const plan = () =>
    [...tablas.payments]
      .sort((a, b) => Number(a.payment_number) - Number(b.payment_number))
      .map((c) => ({
        n: c.payment_number,
        cubierto: tablas.payment_transactions
          .filter((p) => p.payment_id === c.id)
          .reduce((s, p) => s + Number(p.amount), 0),
        estado: c.status,
        paid_date: c.paid_date,
      }));
  return { servicio, plan, tablas };
};

const cuota = (n: number, monto: number, extra: Fila = {}): Fila => ({
  id: `c${n}`,
  quotation_id: Q,
  payment_number: n,
  amount: monto,
  due_date: FUTURO,
  status: 'pendiente',
  paid_date: null,
  ...extra,
});

const pieza = (
  id: number,
  cuotaId: string,
  monto: number,
  grupo: string,
): Fila => ({
  id,
  payment_id: cuotaId,
  quotation_id: Q,
  amount: monto,
  payment_method: 'Transferencia',
  transaction_date: '2026-11-20',
  created_at: `2026-11-20T12:00:0${id % 10}Z`,
  pago_grupo: grupo,
});

const PAGADA_CON_FECHA = { status: 'pagado', paid_date: '2026-11-20' };

describe('una cuota que pierde sus piezas vuelve a estar viva (caso 407)', () => {
  it('407: se borra el único pago de una cuota pagada con paid_date → pendiente y sin fecha', async () => {
    const { servicio, plan } = armar(
      [cuota(1, 1000000, PAGADA_CON_FECHA), cuota(2, 1000000)],
      [pieza(1, 'c1', 1000000, 'g1')],
    );
    await servicio.removePaymentTransaction(1, 1);
    expect(plan()).toEqual([
      { n: 1, cubierto: 0, estado: 'pendiente', paid_date: null },
      { n: 2, cubierto: 0, estado: 'pendiente', paid_date: null },
    ]);
  });

  it('407: al registrarlo de nuevo llena la cuota 1 primero (no la 2: no se cuenta doble)', async () => {
    const { servicio, plan } = armar(
      [cuota(1, 1000000, PAGADA_CON_FECHA), cuota(2, 1000000)],
      [pieza(1, 'c1', 1000000, 'g1')],
    );
    await servicio.removePaymentTransaction(1, 1);
    await servicio.createOverflowPaymentTransaction(
      {
        quotation_id: Q,
        amount: 1000000,
        payment_method: 'Transferencia',
        transaction_date: '2026-11-20',
      },
      1,
    );
    expect(plan().map((c) => [c.n, c.cubierto, c.estado])).toEqual([
      [1, 1000000, 'pagado'],
      [2, 0, 'pendiente'],
    ]);
  });

  it('rectificar a menos un pago repartido: la cuota que pierde su pieza se reabre', async () => {
    const { servicio, plan } = armar(
      [cuota(1, 500000, PAGADA_CON_FECHA), cuota(2, 500000, PAGADA_CON_FECHA)],
      [pieza(1, 'c1', 500000, 'g1'), pieza(2, 'c2', 500000, 'g1')],
    );
    await servicio.updatePaymentTransaction(1, { amount: 500000 }, 1);
    expect(plan()).toEqual([
      { n: 1, cubierto: 500000, estado: 'pagado', paid_date: '2026-11-20' },
      { n: 2, cubierto: 0, estado: 'pendiente', paid_date: null },
    ]);
  });

  it('una pagada por fuera de verdad (nunca tuvo piezas) no cambia al borrar otro pago', async () => {
    const { servicio, plan } = armar(
      [cuota(1, 1000000, PAGADA_CON_FECHA), cuota(2, 1000000)],
      [pieza(1, 'c2', 400000, 'g1')],
    );
    await servicio.removePaymentTransaction(1, 1);
    expect(plan()).toEqual([
      { n: 1, cubierto: 0, estado: 'pagado', paid_date: '2026-11-20' },
      { n: 2, cubierto: 0, estado: 'pendiente', paid_date: null },
    ]);
  });

  it('mover una pieza dentro de su misma cuota (cambiar el monto) no suelta la fecha', async () => {
    const { tablas } = armar(
      [cuota(1, 1000000, PAGADA_CON_FECHA)],
      [pieza(1, 'c1', 1000000, 'g1')],
    );
    const real = new PaymentsRepository(
      baseEnMemoria(tablas),
      mockPinoLogger() as unknown as PinoLogger,
    );
    await real.moverPieza(1, { payment_id: 'c1', amount: 900000 });
    expect(tablas.payments[0].paid_date).toBe('2026-11-20');
    await real.moverPieza(1, { payment_id: 'c9', amount: 900000 });
    expect(tablas.payments[0].paid_date).toBeNull();
  });
});
