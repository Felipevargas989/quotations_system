import { PinoLogger } from 'nestjs-pino';
import { EmailService } from 'src/email/email.service';
import type { QuotationFollowupsService } from 'src/quotation-followups/quotation-followups.service';
import { QuotationsRepository } from 'src/quotations/quotations.repository';
import { QuotationsService } from 'src/quotations/quotations.service';
import type { RefundsService } from 'src/refunds/refunds.service';
import type { User } from 'src/users/entities/user.entity';
import { mockPinoLogger } from '../../testing/mocks';
import type { LeerComprobanteService } from '../comprobantes/leer-comprobante.service';
import { LoQueSobraService } from '../ordenar/lo-que-sobra.service';
import { OrdenarPagosRepository } from '../ordenar/ordenar-pagos.repository';
import { OrdenarPagosService } from '../ordenar/ordenar-pagos.service';
import { PaymentsRepository } from '../payments.repository';
import { PaymentsService } from '../payments.service';
import { SobranteAlRegistrarService } from '../registrar/sobrante-al-registrar.service';

/**
 * LA BASE EN MEMORIA DE LAS PRUEBAS DE LA VARITA (doc 14 §Ordenar pagos).
 * Como la de verdad, no deja borrar una cuota con pagos colgando. La usan
 * `ordenar-pagos.servicio.spec.ts` y `ordenar-pagos-sobrante.servicio.spec.ts`.
 */

export type Cuota = {
  id: string;
  quotation_id: string;
  payment_number: number;
  amount: number;
  due_date: string;
  status: string;
  paid_date: string | null;
  payment_type: string | null;
  notes: string | null;
};
export type Pieza = {
  id: number;
  payment_id: string;
  quotation_id: string;
  amount: number;
  transaction_date: string;
  created_at: string;
  pago_grupo: string;
  payment_method: string;
  notes: string | null;
  receipt_photo_url: string | null;
};

export const Q = '11111111-1111-4111-8111-111111111111';
export const HOY_LEJANO = '2026-12-01';

export class Base {
  cuotas: Cuota[] = [];
  piezas: Pieza[] = [];
  fotos: unknown[] = [];
  fallarFoto = false;
  /** Lo que BelIA ya leyó de cada comprobante (la caché). */
  lecturas: {
    ruta: string;
    es_comprobante: boolean;
    monto: number | null;
    fecha: string | null;
    medio: string | null;
    propina?: number | null;
    total?: number | null;
    tarjeta?: string | null;
  }[] = [];
  private siguiente = 1;
  private ok = <T>(data: T) => Promise.resolve({ data, error: null });

  repo = {
    findAllPaymentsFromQuotation: jest.fn((ids: string[]) =>
      this.ok(
        this.cuotas
          .filter((c) => ids.includes(c.quotation_id))
          .sort((a, b) => a.payment_number - b.payment_number)
          .map((c) => ({
            ...c,
            payment_transactions: this.piezas
              .filter((p) => p.payment_id === c.id)
              .map((p) => ({ ...p })),
          })),
      ),
    ),
    removePayment: jest.fn((id: string) => {
      if (this.piezas.some((p) => p.payment_id === id))
        return Promise.reject(new Error('FK: la cuota tiene pagos colgando'));
      this.cuotas = this.cuotas.filter((c) => c.id !== id);
      return this.ok(null);
    }),
    updatePayment: jest.fn((id: string, cambio: Partial<Cuota>) => {
      Object.assign(this.cuotas.find((c) => c.id === id)!, cambio);
      return this.ok(null);
    }),
    moverPieza: jest.fn(
      (id: number, c: { payment_id: string; amount: number }) => {
        if (!this.cuotas.some((x) => x.id === c.payment_id))
          return Promise.reject(new Error('FK: la cuota no existe'));
        Object.assign(this.piezas.find((p) => p.id === id)!, c);
        return this.ok(null);
      },
    ),
    // «Rectificar pago» (falla del 496, 11-12-2026).
    findPaymentTransactionById: jest.fn((id: number) =>
      this.ok(this.piezas.find((p) => p.id === Number(id)) ?? null),
    ),
    findPaymentById: jest.fn((id: string) =>
      this.ok(this.cuotas.find((c) => c.id === id) ?? null),
    ),
    updatePaymentTransaction: jest.fn((id: number, cambio: Partial<Pieza>) => {
      Object.assign(this.piezas.find((p) => p.id === id)!, cambio);
      return this.ok(null);
    }),
    removeTransactionsByIds: jest.fn((ids: number[]) => {
      this.piezas = this.piezas.filter((p) => !ids.includes(p.id));
      return this.ok(null);
    }),
    // Como el de verdad: la pieza nueva entra a la cuota que le dicen.
    createPaymentTransaction: jest.fn((t: Omit<Pieza, 'id' | 'created_at'>) => {
      const id = 9000 + this.piezas.length;
      this.piezas.push({
        ...{ notes: null, receipt_photo_url: null },
        ...t,
        id,
        created_at: `${t.transaction_date}T18:00:00Z`,
      } as Pieza);
      return this.ok({ id });
    }),
    cuentaDelEvento: jest.fn(() =>
      Promise.resolve({
        total: this.total,
        cancelada: this.estado === 'cancelada',
        reembolsos: this.reembolsos.reduce((s, r) => s + r.amount, 0),
        adicional:
          this.adicionales.reduce((s, x) => s + x, 0) +
          this.adicionalesDelRegistro.reduce((s, x) => s + x, 0),
      }),
    ),
    // El candado de la migración 243: una fila por evento.
    tomarCandado: jest.fn((_e: number, qid: string) => {
      if (this.candados.has(qid)) return Promise.resolve(false);
      this.candados.add(qid);
      return Promise.resolve(true);
    }),
    soltarCandado: jest.fn((qid: string) => {
      this.candados.delete(qid);
      return Promise.resolve();
    }),
  };

  ordenarRepo = {
    guardarFoto: jest.fn((f: unknown) => {
      if (this.fallarFoto) return Promise.reject(new Error('sin tabla'));
      this.fotos.push(JSON.parse(JSON.stringify(f)));
      return Promise.resolve(1);
    }),
    crearCuota: jest.fn((c: Omit<Cuota, 'id' | 'paid_date'>) => {
      const id = `n${this.siguiente++}`;
      this.cuotas.push({ ...c, id, paid_date: null });
      return Promise.resolve(id);
    }),
    lecturas: jest.fn((_empresa: number, rutas: string[]) =>
      Promise.resolve(this.lecturas.filter((l) => rutas.includes(l.ruta))),
    ),
    guardarLectura: jest.fn().mockResolvedValue(undefined),
    descargarComprobante: jest.fn(),
    cotizacionDeLaEmpresa: jest.fn().mockResolvedValue(true),
    planAcordado: jest.fn(),
    adicionalCobrado: jest.fn(() =>
      Promise.resolve(this.adicionales.reduce((s, x) => s + x, 0)),
    ),
    anotarAdicional: jest.fn((_e: number, _foto: number, monto: number) => {
      this.adicionales.push(monto);
      return Promise.resolve();
    }),
    adicionalDelRegistro: jest.fn(() =>
      Promise.resolve(this.adicionalesDelRegistro.reduce((s, x) => s + x, 0)),
    ),
    anotarAdicionalDelRegistro: jest.fn(
      (_e: number, _q: string, monto: number) => {
        this.adicionalesDelRegistro.push(monto);
        return Promise.resolve();
      },
    ),
  };

  /** Los reembolsos de la cotización (la tabla `refunds`). */
  reembolsos: {
    amount: number;
    is_paid: boolean;
    refund_date?: string;
    payment_method?: string;
  }[] = [];
  /** Lo anotado como adicional cobrado en cada orden (migración 241). */
  adicionales: number[] = [];
  /** Lo anotado como adicional al registrar un pago (migración 242). */
  adicionalesDelRegistro: number[] = [];
  refunds = {
    findByQuotation: jest.fn(() =>
      Promise.resolve(this.reembolsos.map((r) => ({ ...r }))),
    ),
    create: jest.fn((r: { amount: number }) => {
      this.reembolsos.push({ amount: r.amount, is_paid: false });
      return Promise.resolve({});
    }),
    // Como el de verdad: descuenta de lo pendiente y nace pagado.
    registrar: jest.fn(
      (
        _e: number,
        _q: string,
        c: { amount: number; refund_date: string; payment_method: string },
      ) => {
        const pendiente = this.reembolsos.find((r) => !r.is_paid)!;
        pendiente.amount -= c.amount;
        if (pendiente.amount === 0)
          this.reembolsos.splice(this.reembolsos.indexOf(pendiente), 1);
        this.reembolsos.push({
          amount: c.amount,
          is_paid: true,
          refund_date: c.refund_date,
          payment_method: c.payment_method,
        });
        return Promise.resolve({});
      },
    ),
  };

  bitacora = { create: jest.fn().mockResolvedValue({}) };
  lector = { leer: jest.fn() };
  correo = { sendEmail: jest.fn() };

  /** Los eventos con el candado de los pagos tomado (migración 243). */
  candados = new Set<string>();

  /** El total y el estado de la cotización (los fija `servicios`). */
  total = 2526700;
  estado = 'aceptada';

  servicios(estado = 'aceptada', total = 2526700) {
    this.total = total;
    this.estado = estado;
    const quotations = {
      findOne: jest.fn().mockResolvedValue({
        data: {
          id: Q,
          company_id: 1,
          quotation_number: 900,
          total_amount: total,
          quotation_status: estado,
        },
      }),
      anotarCambioDeEstado: jest.fn(),
    } as unknown as QuotationsService;
    const pagos = new PaymentsService(
      this.repo as unknown as PaymentsRepository,
      { update: jest.fn() } as unknown as QuotationsRepository,
      quotations,
      this.correo as unknown as EmailService,
      mockPinoLogger() as unknown as PinoLogger,
    );
    const loQueSobra = new LoQueSobraService(
      this.ordenarRepo as unknown as OrdenarPagosRepository,
      this.refunds as unknown as RefundsService,
      mockPinoLogger() as unknown as PinoLogger,
    );
    const varita = new OrdenarPagosService(
      this.ordenarRepo as unknown as OrdenarPagosRepository,
      this.repo as unknown as PaymentsRepository,
      pagos,
      quotations,
      this.lector as unknown as LeerComprobanteService,
      loQueSobra,
      mockPinoLogger() as unknown as PinoLogger,
      this.bitacora as unknown as QuotationFollowupsService,
    );
    const registro = new SobranteAlRegistrarService(
      pagos,
      loQueSobra,
      mockPinoLogger() as unknown as PinoLogger,
    );
    return { pagos, varita, registro };
  }

  plan() {
    return this.cuotas
      .slice()
      .sort((a, b) => a.payment_number - b.payment_number)
      .map((c) => [
        c.payment_number,
        c.amount,
        c.due_date,
        c.payment_type,
        c.status,
      ]);
  }
}

export const usuario = {
  id: 'u1',
  company_id: 1,
  full_name: 'Camila',
  email: 'camila@ejemplo.cl',
} as unknown as User;
