import { Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { SupabaseService } from 'src/supabase/supabase.service';
import type { CasillaDeServicios } from './propuesta';

/** Una cabaña cerrada en Aloha (migración 224). */
export interface CierreDeCabana {
  id: number;
  unit_id: string;
  tipo: string;
  llegada: string;
  salida: string;
  aloha_reserva_id: string;
  codigo: string | null;
  estado: 'cerrada' | 'cancelada';
  creado_en: string;
}

/** Lo que el cierre necesita de la cotización. */
export interface CotizacionParaCerrar {
  id: string;
  quotation_number: number;
  event_date: string | null;
  event_end_date: string | null;
  cliente: string | null;
  casillas: CasillaDeServicios[];
}

const COLUMNAS =
  'id, unit_id, tipo, llegada, salida, aloha_reserva_id, codigo, estado, creado_en';

/** Los cierres de cabañas y la cotización que los pide. Siempre por
 *  empresa. */
@Injectable()
export class CierresDeCabanasRepository {
  constructor(
    private readonly supabase: SupabaseService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(CierresDeCabanasRepository.name);
  }

  async cotizacion(
    companyId: number,
    quotationId: string,
  ): Promise<CotizacionParaCerrar | null> {
    const { data, error } = await this.supabase.client
      .from('quotations')
      .select(
        'id, quotation_number, event_date, event_end_date, items, clients(name)',
      )
      .eq('company_id', companyId)
      .eq('id', quotationId)
      .maybeSingle();
    if (error) throw error;
    if (!data) return null;
    const fila = data as unknown as {
      id: string;
      quotation_number: number;
      event_date: string | null;
      event_end_date: string | null;
      items?: { variable_services?: CasillaDeServicios[] } | null;
      clients?: { name?: string | null } | null;
    };
    return {
      id: fila.id,
      quotation_number: fila.quotation_number,
      event_date: fila.event_date,
      event_end_date: fila.event_end_date,
      cliente: fila.clients?.name ?? null,
      casillas: fila.items?.variable_services ?? [],
    };
  }

  async deLaCotizacion(
    companyId: number,
    quotationId: string,
  ): Promise<CierreDeCabana[]> {
    const { data, error } = await this.supabase.client
      .from('cierres_de_cabanas')
      .select(COLUMNAS)
      .eq('company_id', companyId)
      .eq('quotation_id', quotationId)
      .order('creado_en', { ascending: true });
    if (error) throw error;
    return (data ?? []) as CierreDeCabana[];
  }

  async guardar(
    companyId: number,
    fila: {
      quotation_id: string;
      unit_id: string;
      tipo: string;
      llegada: string;
      salida: string;
      aloha_reserva_id: string;
      codigo: string | null;
      creado_por: string | null;
    },
  ): Promise<void> {
    const { error } = await this.supabase.client
      .from('cierres_de_cabanas')
      .upsert([{ company_id: companyId, ...fila, estado: 'cerrada' }], {
        onConflict: 'company_id,aloha_reserva_id',
      });
    if (error) throw error;
  }

  async cancelado(companyId: number, id: number): Promise<void> {
    const { error } = await this.supabase.client
      .from('cierres_de_cabanas')
      .update({ estado: 'cancelada', cancelado_en: new Date().toISOString() })
      .eq('company_id', companyId)
      .eq('id', id);
    if (error) throw error;
  }
}
