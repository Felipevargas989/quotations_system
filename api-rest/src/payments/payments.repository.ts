import { Injectable } from '@nestjs/common';
import { PostgrestError } from '@supabase/supabase-js';
import { PinoLogger } from 'nestjs-pino';
import { Company } from 'src/companies/entities/company.entity';
import { mensajeDe } from 'src/logging/mensaje-de-error';
import { Quotation } from 'src/quotations/entities/quotation.entity';
import { SupabaseService } from 'src/supabase/supabase.service';
import { PaymentStatus } from './constants';
import { hoyEnChile } from './cuotas-que-se-llenan';
import { UpdatePaymentTransactionDto } from './dto/update-payment-transaction.dto';
import { Payment, PaymentTransaction } from './entities/payment.entity';
import { faltaLaMigracion } from './falta-la-migracion';
import {
  CreatePayment,
  CreatePaymentTransaction,
  PaymentWithTransactionsAndQuotation,
  UpdatePayment,
} from './interfaces/payments.types';
import { CuotaPorCrear } from './plan-editado';

/** Cuántos ids de cotización van en una consulta de cuotas: 150 uuid
 *  dejan la dirección bajo los 6.000 caracteres. */
export const IDS_POR_TANDA = 150;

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
      `findAllPaymentsFromQuotation with ${quotationIds.length} quotationIds and companyId ${companyId}`,
    );
    // EN TANDAS (19-12-2026): la lista de ids viaja en la dirección de la
    // consulta, y con unas 500 cotizaciones (el Dashboard en «Último año»)
    // la dirección pasa el largo que acepta la base y la consulta se
    // rechaza. El panel mostraba Cobrado y Por cobrar vacíos. Con pocas
    // cotizaciones va una sola consulta, como siempre.
    if (quotationIds.length > IDS_POR_TANDA) {
      const juntas: PaymentWithTransactionsAndQuotation[] = [];
      for (let i = 0; i < quotationIds.length; i += IDS_POR_TANDA) {
        const { data, error } = await this.findAllPaymentsFromQuotation(
          quotationIds.slice(i, i + IDS_POR_TANDA),
          companyId,
          filterStatus,
        );
        if (error) return { data: null, error };
        juntas.push(...(data ?? []));
      }
      // Mismo orden que una sola consulta: por número de cuota.
      juntas.sort((a, b) => a.payment_number - b.payment_number);
      return { data: juntas, error: null };
    }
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
    if (error)
      this.logger.error(
        `findAllPaymentsFromQuotation falló: ${mensajeDe(error)}`,
      );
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
    this.siFaltaLaMigracion('adicionalesPorEvento fotos', fotos.error);
    for (const f of (fotos.data ?? []) as {
      quotation_id: string;
      adicional_cobrado: number;
    }[])
      sumar(f.quotation_id, f.adicional_cobrado);
    const registro = await this.supabase.client
      .from('adicionales_cobrados')
      .select('quotation_id, monto')
      .eq('company_id', companyId);
    this.siFaltaLaMigracion('adicionalesPorEvento registro', registro.error);
    for (const f of (registro.data ?? []) as {
      quotation_id: string;
      monto: number;
    }[])
      sumar(f.quotation_id, f.monto);
    return mapa;
  }

  /**
   * Solo la falta de la migración 241 o 242 se acepta en silencio (mejora 4
   * de la revisión del 11-12-2026); cualquier otro error corta.
   */
  private siFaltaLaMigracion(donde: string, error: PostgrestError | null) {
    if (!error) return;
    if (!faltaLaMigracion(error)) throw error;
    this.logger.warn(`${donde}: falta la migración (${mensajeDe(error)})`);
  }

  /**
   * La plata de UNA cotización de la empresa (revisión del 11-12-2026,
   * falla 2): su total, si está anulada, todos sus reembolsos (pendientes
   * o devueltos) y lo cobrado como adicional. Con esto y las cuotas,
   * `plataFueraDeLasCuotas` dice qué parte de lo abonado no llena cuotas.
   */
  async cuentaDelEvento(
    companyId: Company['id'],
    quotationId: string,
  ): Promise<{
    total: number;
    cancelada: boolean;
    reembolsos: number;
    adicional: number;
  }> {
    const cotizacion = await this.supabase.client
      .from('quotations')
      .select('total_amount, quotation_status')
      .eq('id', quotationId)
      .eq('company_id', companyId)
      .single();
    if (cotizacion.error) throw cotizacion.error;
    const reembolsos = await this.supabase.client
      .from('refunds')
      .select('amount, quotations!inner(company_id)')
      .eq('quotation_id', quotationId)
      .eq('quotations.company_id', companyId);
    if (reembolsos.error) throw reembolsos.error;
    const fotos = await this.supabase.client
      .from('fotos_del_plan_de_pagos')
      .select('adicional_cobrado')
      .eq('company_id', companyId)
      .eq('quotation_id', quotationId)
      .gt('adicional_cobrado', 0);
    this.siFaltaLaMigracion('cuentaDelEvento fotos', fotos.error);
    const registro = await this.supabase.client
      .from('adicionales_cobrados')
      .select('monto')
      .eq('company_id', companyId)
      .eq('quotation_id', quotationId);
    this.siFaltaLaMigracion('cuentaDelEvento registro', registro.error);
    const sumar = (filas: unknown[] | null, campo: string) =>
      ((filas ?? []) as Record<string, unknown>[]).reduce(
        (s, f) => s + (Number(f[campo]) || 0),
        0,
      );
    const q = cotizacion.data as {
      total_amount: unknown;
      quotation_status: string;
    };
    return {
      total: Number(q.total_amount) || 0,
      cancelada: q.quotation_status === 'cancelada',
      reembolsos: sumar(reembolsos.data, 'amount'),
      adicional:
        sumar(fotos.data, 'adicional_cobrado') + sumar(registro.data, 'monto'),
    };
  }

  /**
   * EL CANDADO DE LOS PAGOS (migración 244, mejora 5 de la revisión del
   * 11-12-2026): una sola fila por evento. Devuelve `false` si otro envío lo
   * tiene; `null` si la tabla todavía no existe (sigue sin candado). Uno de
   * más de 2 minutos se da por abandonado.
   */
  async tomarCandado(
    companyId: Company['id'],
    quotationId: string,
    que: string,
  ): Promise<boolean | null> {
    const vencido = new Date(Date.now() - 2 * 60 * 1000).toISOString();
    const viejo = await this.supabase.client
      .from('candados_de_pagos')
      .delete()
      .eq('quotation_id', quotationId)
      .lt('desde', vencido);
    if (viejo.error) {
      if (faltaLaMigracion(viejo.error)) {
        this.logger.warn(`candado: falta la migración 244`);
        return null;
      }
      throw viejo.error;
    }
    const { error } = await this.supabase.client
      .from('candados_de_pagos')
      .insert({ quotation_id: quotationId, company_id: companyId, que });
    if (!error) return true;
    if (error.code === '23505') return false;
    if (faltaLaMigracion(error)) {
      this.logger.warn(`candado: falta la migración 244`);
      return null;
    }
    throw error;
  }

  async soltarCandado(quotationId: string) {
    const { error } = await this.supabase.client
      .from('candados_de_pagos')
      .delete()
      .eq('quotation_id', quotationId);
    if (error) this.logger.warn(`soltar el candado: ${error.message}`);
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

  /** Mueve una pieza de pago a otra cuota y/o cambia su monto. Si sale
   *  de su cuota, esa cuota suelta su `paid_date` (`soltarFechaDePago`). */
  async moverPieza(
    paymentTransactionId: PaymentTransaction['id'],
    cambio: { payment_id: Payment['id']; amount: number },
  ) {
    this.logger.info(
      `moverPieza ${paymentTransactionId} ${JSON.stringify(cambio)}`,
    );
    const origen = await this.cuotasDeLasPiezas([paymentTransactionId]);
    const r = await this.supabase.client
      .from('payment_transactions')
      .update(cambio)
      .eq('id', paymentTransactionId);
    if (r.error) return r;
    const error = await this.soltarFechaDePago(
      origen.filter((id) => id !== cambio.payment_id),
    );
    return error ? { ...r, error } : r;
  }

  /** Borra piezas de pago; sus cuotas sueltan su `paid_date`
   *  (`soltarFechaDePago`). */
  async removeTransactionsByIds(ids: PaymentTransaction['id'][]) {
    this.logger.info(`removeTransactionsByIds ${JSON.stringify(ids)}`);
    const origen = await this.cuotasDeLasPiezas(ids);
    const r = await this.supabase.client
      .from('payment_transactions')
      .delete()
      .in('id', ids);
    if (r.error) return r;
    const error = await this.soltarFechaDePago(origen);
    return error ? { ...r, error } : r;
  }

  /** Las cuotas donde están hoy estas piezas. */
  private async cuotasDeLasPiezas(
    ids: PaymentTransaction['id'][],
  ): Promise<Payment['id'][]> {
    if (ids.length === 0) return [];
    const { data, error } = await this.supabase.client
      .from('payment_transactions')
      .select('payment_id')
      .in('id', ids);
    if (error) throw error;
    return [
      ...new Set(
        ((data || []) as { payment_id: Payment['id'] }[]).map(
          (p) => p.payment_id,
        ),
      ),
    ];
  }

  /**
   * UNA CUOTA QUE PIERDE SUS PIEZAS NO QUEDA «PAGADA POR FUERA» (caso 407,
   * 11-12-2026). «Pagada por fuera» es pagada + `paid_date` + sin piezas, y
   * el llenado no la toca nunca (doc 14). Eventia no escribe `paid_date`:
   * lo dejó una carga de datos. Si una cuota con esa fecha pierde su único
   * pago (borrar, rectificar, la varita), quedaba igualita a una por fuera,
   * pagada sin plata, y el pago registrado de nuevo se iba a la cuota
   * siguiente. Toda cuota de la que sale una pieza suelta su fecha: el
   * llenado la ve viva y le pone su estado. Las por fuera de verdad nunca
   * tuvieron piezas, así que esto no las alcanza. Va aquí, en las dos
   * únicas escrituras que sacan piezas de una cuota, para que ningún
   * camino lo olvide.
   */
  private async soltarFechaDePago(cuotas: Payment['id'][]) {
    if (cuotas.length === 0) return null;
    const { error } = await this.supabase.client
      .from('payments')
      .update({ paid_date: null })
      .in('id', cuotas)
      .not('paid_date', 'is', null);
    return error;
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
