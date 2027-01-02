import { Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { formatearRut, normalizarRut } from 'src/people/utils/rut';
import { SupabaseService } from 'src/supabase/supabase.service';
import type { AmbienteDeFacturacion } from '../facturacion-cl/facturacion-cl';
import { FACTURADO } from '../facturas/fila-de-la-lista';
import type { DocumentoDeLaCuenta } from './cuenta';

const COLUMNAS =
  'id, tipo, folio, estado, total, fecha_emision, modifica_id, codigo_referencia, quotation_id, vencimiento, razon_social:receptor->>razon_social';

export interface CotizacionDeLaCuenta {
  id: string;
  quotation_number: number;
  quotation_status: string;
  event_type: string | null;
  event_date: string | null;
  total_amount: number | string;
  payments: {
    amount: number | string;
    status: string;
    due_date: string | null;
    payment_transactions: { amount: number | string }[] | null;
  }[];
}

// Cada consulta filtra por company_id (mapa 22). Solo lee.
@Injectable()
export class CuentaDelClienteRepository {
  constructor(
    private readonly supabase: SupabaseService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(CuentaDelClienteRepository.name);
  }

  async cliente(clientId: string, companyId: number) {
    const { data, error } = await this.supabase.client
      .from('clients')
      .select('id, client_type, razones_sociales(rut)')
      .eq('id', clientId)
      .eq('company_id', companyId)
      .maybeSingle();
    if (error) throw error;
    return data as {
      id: string;
      client_type: string | null;
      razones_sociales: { rut: string }[] | null;
    } | null;
  }

  async cotizaciones(clientId: string, companyId: number) {
    this.logger.info(`cuenta del cliente ${clientId}`);
    const { data, error } = await this.supabase.client
      .from('quotations')
      .select(
        'id, quotation_number, quotation_status, event_type, event_date, total_amount, payments(amount, status, due_date, payment_transactions(amount))',
      )
      .eq('client_id', clientId)
      .eq('company_id', companyId);
    if (error) throw error;
    return (data ?? []) as unknown as CotizacionDeLaCuenta[];
  }

  /** Lo emitido de sus eventos y lo emitido a sus RUT sin evento, con las
   *  notas de los dos. */
  async documentos(
    companyId: number,
    ambiente: AmbienteDeFacturacion,
    eventos: string[],
    ruts: string[],
  ): Promise<DocumentoDeLaCuenta[]> {
    const base = () =>
      this.supabase.client
        .from('documentos_tributarios')
        .select(COLUMNAS)
        .eq('company_id', companyId)
        .eq('ambiente', ambiente)
        .in('tipo', [33, 39, 56, 61])
        .in('estado', FACTURADO);
    const escritos = [
      ...new Set(
        ruts.flatMap((r) => {
          const rut = normalizarRut(r);
          return rut ? [rut, formatearRut(rut)] : [];
        }),
      ),
    ];
    const respuestas = await Promise.all([
      ...(eventos.length ? [base().in('quotation_id', eventos)] : []),
      ...(escritos.length
        ? [base().is('quotation_id', null).in('receptor->>rut', escritos)]
        : []),
    ]);
    return respuestas.flatMap(({ data, error }) => {
      if (error) throw error;
      return ((data ?? []) as unknown as DocumentoDeLaCuenta[]).map((d) => ({
        ...d,
        total: Number(d.total),
      }));
    });
  }
}
