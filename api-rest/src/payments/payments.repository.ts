import { Injectable } from '@nestjs/common';
import { PostgrestError } from '@supabase/supabase-js';
import { PinoLogger } from 'nestjs-pino';
import { Company } from 'src/companies/entities/company.entity';
import { Quotation } from 'src/quotations/entities/quotation.entity';
import { SupabaseService } from 'src/supabase/supabase.service';
import { PaymentStatus } from './constants';
import { hoyEnChile } from './cuotas-que-se-llenan';
import { UpdatePaymentTransactionDto } from './dto/update-payment-transaction.dto';
import { Payment, PaymentTransaction } from './entities/payment.entity';
import {
  CreatePayment,
  CreatePaymentTransaction,
  PaymentWithTransactionsAndQuotation,
  UpdatePayment,
} from './interfaces/payments.types';
import { CuotaPorCrear } from './plan-editado';

@Injectable()
export class PaymentsRepository {
  constructor(
    private readonly supabase: SupabaseService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(PaymentsRepository.name);
  }
  async findAllPaymentsFromQuotation(
    quotationIds: Quotation['id'][],
    companyId: Company['id'],
    filterStatus?: PaymentStatus[],
  ): Promise<{
    data: PaymentWithTransactionsAndQuotation[] | null;
    error: PostgrestError | null;
  }> {
    this.logger.info(
      `findAllPaymentsFromQuotation with quotationId ${JSON.stringify(quotationIds)} and companyId ${companyId}`,
    );
    // crate query object
    const query = this.supabase.client.from('payments').select(
      // `!inner` (11-09-2026): sin él, `.eq('quotations.company_id')` no
      // acota las cuotas, solo deja el embebido en nulo, y con el id de
      // una cotización ajena se leían y abonaban sus cuotas.
      `
        *,
        quotations!inner (
          company_id,
          quotation_number,
          clients (
            name
          )
        ),
        payment_transactions (
          id,
          amount,
          transaction_date,
          notes,
          payment_method,
          receipt_photo_url,
          created_at,
          created_by,
          pago_grupo
        )
      `,
    );

    if (filterStatus) {
      query.in('status', filterStatus);
    }
    query
      .eq('quotations.company_id', companyId)
      .in('quotation_id', quotationIds)
      // be careful when changing this, it will affect the payment number in update payment plan
      .order('payment_number', { ascending: true });

    const { data, error } = await query;
    return {
      data: data as unknown as PaymentWithTransactionsAndQuotation[],
      error,
    };
  }

  async findAllPaymentsWithTransactions(
    companyId: Company['id'] | undefined,
    status?: PaymentStatus[],
    dueDate?: Date | Date[],
  ): Promise<{
    data: PaymentWithTransactionsAndQuotation[];
    error: PostgrestError | null;
  }> {
    this.logger.info(
      `findAllPaymentsWithTransactions with companyId ${companyId}`,
    );

    const query = this.supabase.client.from('payments').select(
      `
    *,
    quotations!inner (
      id,
      company_id,
      quotation_number,
      quotation_status,
      event_date,
      event_end_date,
      total_amount,
      has_contract,
      contact_name,
      mandante:client_contacts!quotations_client_contact_id_fkey (
        name,
        email,
        portal_token
      ),
      clients!inner (
        name,
        email,
        client_contacts (
          name,
          phone,
          email
        )
      ),
      companies!inner (
        name
      )
    ),
    payment_transactions (
      id,
      amount,
      transaction_date,
      notes,
      payment_method,
      receipt_photo_url,
      created_at,
      created_by,
      pago_grupo
    )
  `,
    );

    if (companyId) {
      query.eq('quotations.company_id', companyId);
    }
    if (status) {
      query.in('status', status);
    }

    if (dueDate) {
      const dueDates = Array.isArray(dueDate) ? dueDate : [dueDate];

      if (dueDates.length === 1) {
        query.eq('due_date', dueDates[0]?.toISOString());
      } else if (dueDates.length > 1) {
        query.in(
          'due_date',
          dueDates.map((date) => date.toISOString()),
        );
      }
    }
    // order
    query.order('created_at', { ascending: false });

    const { data, error } = await query;

    if (error) {
      this.logger.error(error);
      return { data: [], error };
    }
    return {
      data: data as PaymentWithTransactionsAndQuotation[],
      error,
    };
  }

  // Las cuotas nuevas del plan (doc 14 §Editar el plan): las arma
  // `planEditado`, con su número, fecha AAAA-MM-DD y estado.
  async createPaymentPlan(
    payments: (CuotaPorCrear & { quotation_id: Quotation['id'] })[],
  ) {
    this.logger.info(
      `createPaymentPlan with payments ${JSON.stringify(payments)}`,
    );
    return this.supabase.client.from('payments').insert(payments);
  }

  /**
   * LOS EVENTOS SIN PLAN DE PAGOS (Felipe, 28-10-2026: "los eventos no
   * deberían desaparecer"). Post-Venta arma su lista desde las cuotas, así
   * que una cotización aceptada, realizada o anulada sin ninguna cuota no
   * aparecía (caso 703). Trae esas cotizaciones con la MISMA forma que el
   * embebido `quotations` de `findAllPaymentsWithTransactions`, para que la
   * pantalla arme la fila igual. El filtro de las que no tienen cuotas lo
   * hace el servicio: VDS tiene 155 cotizaciones de post-venta (28-10-2026).
   */
  /**
   * Lo cobrado como adicional, por cotización y SOLO de la empresa (doc 14
   * «Pagaron de más» punto 9): lo de la varita (241, la foto) más lo de
   * «Registrar pago» (242). Sin una de las dos tablas (la base sin la
   * migración) cuenta lo que haya en la otra.
   */
  async adicionalesPorEvento(
    companyId: Company['id'],
  ): Promise<Record<string, number>> {
    const mapa: Record<string, number> = {};
    const sumar = (qid: string, monto: unknown) => {
      const n = Number(monto) || 0;
      if (n > 0) mapa[qid] = (mapa[qid] || 0) + n;
    };
    const fotos = await this.supabase.client
      .from('fotos_del_plan_de_pagos')
      .select('quotation_id, adicional_cobrado')
      .eq('company_id', companyId)
      .gt('adicional_cobrado', 0);
    if (fotos.error)
      this.logger.warn(`adicionalesPorEvento fotos: ${fotos.error.message}`);
    for (const f of (fotos.data ?? []) as {
      quotation_id: string;
      adicional_cobrado: number;
    }[])
      sumar(f.quotation_id, f.adicional_cobrado);
    const registro = await this.supabase.client
      .from('adicionales_cobrados')
      .select('quotation_id, monto')
      .eq('company_id', companyId);
    if (registro.error)
      this.logger.warn(
        `adicionalesPorEvento registro: ${registro.error.message}`,
      );
    for (const f of (registro.data ?? []) as {
      quotation_id: string;
      monto: number;
    }[])
      sumar(f.quotation_id, f.monto);
    return mapa;
  }

  /**
   * Lo cobrado como adicional de UNA cotización de la empresa (doc 14
   * «Pagaron de más», punto 10): lo que la cascada del plan pasa a
   * `saldoDelEvento` cuando cambia el total.
   */
  async adicionalDelEvento(
    companyId: Company['id'],
    quotationId: string,
  ): Promise<number> {
    const adicionales = await this.adicionalesPorEvento(companyId);
    return adicionales[quotationId] || 0;
  }

  async findEventosSinPlan(companyId: Company['id']) {
    this.logger.info(`findEventosSinPlan with companyId ${companyId}`);
    return this.supabase.client
      .from('quotations')
      .select(
        `
      id,
      company_id,
      quotation_number,
      quotation_status,
      event_date,
      event_end_date,
      total_amount,
      has_contract,
      contact_name,
      mandante:client_contacts!quotations_client_contact_id_fkey (
        name,
        email,
        portal_token
      ),
      clients!inner (
        name,
        email,
        client_contacts (
          name,
          phone,
          email
        )
      ),
      payments ( id )
    `,
      )
      .eq('company_id', companyId)
      .in('quotation_status', ['aceptada', 'realizada', 'cancelada']);
  }

  async createPayment(payment: CreatePayment) {
    this.logger.info(`createPayment with payment ${JSON.stringify(payment)}`);
    return this.supabase.client.from('payments').insert(payment);
  }

  async deletePaymentsByQuotationId(
    quotationId: Quotation['id'],
    companyId: Company['id'],
  ) {
    this.logger.info(
      `deletePaymentsByQuotationId with quotationId ${quotationId} and companyId ${companyId}`,
    );
    return this.supabase.client
      .from('payments')
      .delete()
      .eq('quotation_id', quotationId);
  }

  async findPaymentById(
    paymentId: Payment['id'],
    companyId: Company['id'],
  ): Promise<{
    data: Payment | null;
    error: PostgrestError | null;
  }> {
    this.logger.info(
      `findPaymentById with paymentId ${paymentId} and companyId ${companyId}`,
    );
    return this.supabase.client
      .from('payments')
      .select('*, quotations!inner (company_id)')
      .eq('id', paymentId)
      .eq('quotations.company_id', companyId)
      .single();
  }

  async findAllTransactionsByPaymentId(paymentId: Payment['id']) {
    this.logger.info(
      `findAllTransactionsByPaymentId with paymentId ${paymentId}`,
    );
    return this.supabase.client
      .from('payment_transactions')
      .select('*')
      .eq('payment_id', paymentId);
  }

  async createPaymentTransaction(paymentTransaction: CreatePaymentTransaction) {
    this.logger.info(
      `createPaymentTransaction with paymentTransaction ${JSON.stringify(paymentTransaction)}`,
    );
    return this.supabase.client
      .from('payment_transactions')
      .insert(paymentTransaction);
  }

  /**
   * El nombre de quien registró cada pago (10-12-2026). Solo perfiles de
   * la MISMA empresa: un `created_by` de otra empresa no devuelve nombre.
   */
  async nombresDeQuienesRegistraron(
    userIds: string[],
    companyId: Company['id'],
  ): Promise<Map<string, string>> {
    const nombres = new Map<string, string>();
    if (userIds.length === 0) return nombres;
    const { data, error } = await this.supabase.client
      .from('user_profiles')
      .select('user_id, full_name, email')
      .eq('company_id', companyId)
      .in('user_id', userIds);
    if (error) {
      this.logger.error(error);
      return nombres;
    }
    for (const u of (data ?? []) as {
      user_id: string;
      full_name: string | null;
      email: string | null;
    }[]) {
      const nombre = (u.full_name || '').trim() || u.email || '';
      if (nombre) nombres.set(u.user_id, nombre);
    }
    return nombres;
  }

  async updatePayment(paymentId: Payment['id'], updatePayment: UpdatePayment) {
    this.logger.info(
      `updatePayment with paymentId ${paymentId} and status ${JSON.stringify(updatePayment)}`,
    );
    return this.supabase.client
      .from('payments')
      .update(updatePayment)
      .eq('id', paymentId);
  }

  async updatePaymentTransaction(
    paymentTransactionId: PaymentTransaction['id'],
    updatePaymentTransaction: UpdatePaymentTransactionDto,
  ) {
    this.logger.info(
      `updatePaymentTransaction with paymentTransactionId ${paymentTransactionId} and updatePaymentTransaction ${JSON.stringify(updatePaymentTransaction)}`,
    );
    return this.supabase.client
      .from('payment_transactions')
      .update(updatePaymentTransaction)
      .eq('id', paymentTransactionId);
  }

  async findPaymentTransactionById(
    paymentTransactionId: PaymentTransaction['id'],
  ): Promise<{
    data: PaymentTransaction | null;
    error: PostgrestError | null;
  }> {
    this.logger.info(
      `findPaymentTransactionById with paymentTransactionId ${paymentTransactionId}`,
    );
    return this.supabase.client
      .from('payment_transactions')
      .select('*')
      .eq('id', paymentTransactionId)
      .single();
  }

  async removePaymentTransaction(
    paymentTransactionId: PaymentTransaction['id'],
  ) {
    this.logger.info(
      `removePaymentTransaction with paymentTransactionId ${paymentTransactionId}`,
    );
    return this.supabase.client
      .from('payment_transactions')
      .delete()
      .eq('id', paymentTransactionId);
  }

  async removePayment(paymentId: Payment['id']) {
    this.logger.info(`removePayment with paymentId ${paymentId}`);
    return this.supabase.client.from('payments').delete().eq('id', paymentId);
  }

  /**
   * CUOTAS QUE SE LLENAN (doc 14, migración 118): las piezas de un mismo
   * pago repartido en varias cuotas comparten `pago_grupo`.
   */
  async findTransactionsByGroup(pagoGrupo: string) {
    this.logger.info(`findTransactionsByGroup ${pagoGrupo}`);
    return this.supabase.client
      .from('payment_transactions')
      .select('*')
      .eq('pago_grupo', pagoGrupo);
  }

  /** Mueve una pieza de pago a otra cuota y/o cambia su monto. */
  async moverPieza(
    paymentTransactionId: PaymentTransaction['id'],
    cambio: { payment_id: Payment['id']; amount: number },
  ) {
    this.logger.info(
      `moverPieza ${paymentTransactionId} ${JSON.stringify(cambio)}`,
    );
    return this.supabase.client
      .from('payment_transactions')
      .update(cambio)
      .eq('id', paymentTransactionId);
  }

  async removeTransactionsByIds(ids: PaymentTransaction['id'][]) {
    this.logger.info(`removeTransactionsByIds ${JSON.stringify(ids)}`);
    return this.supabase.client
      .from('payment_transactions')
      .delete()
      .in('id', ids);
  }

  async removePaymentTransactionsByPaymentId(paymentId: Payment['id']) {
    this.logger.info(
      `removePaymentTransactionsByPaymentId with paymentId ${paymentId}`,
    );
    return this.supabase.client
      .from('payment_transactions')
      .delete()
      .eq('payment_id', paymentId);
  }

  async updateOverduePayments() {
    this.logger.info(
      `updateOverduePayments with due_date ${new Date().toISOString()}`,
    );
    return await this.supabase.client
      .from('payments')
      .update({ status: PaymentStatus.VENCIDO })
      .eq('status', PaymentStatus.PENDIENTE)
      // Estrictamente ANTES de hoy en Chile (07-10-2026): con `lte` y la
      // hora UTC, el reloj de la 1 AM (22:00 en Chile) marcaba vencidas
      // las cuotas que vencían AL DÍA SIGUIENTE — la cuota 2 de la 552
      // amaneció vencida el día de su vencimiento y su correo de "vence
      // hoy" no pudo salir.
      .lt('due_date', hoyEnChile())
      .select();
  }
}
