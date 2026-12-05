import { Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { SupabaseService } from 'src/supabase/supabase.service';
import type { PagoDeAloha } from './pagos';

/** De qué reserva es el pago, para mostrarlo en el cierre. */
export interface ReservaDelPago {
  reserva_id: string;
  codigo: string | null;
  huesped: string | null;
  cabana: string | null;
}

/** Los pagos que avisa Aloha (migración 235, doc 26 §6). Por empresa. */
@Injectable()
export class PagosDeAlohaRepository {
  constructor(
    private readonly supabase: SupabaseService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(PagosDeAlohaRepository.name);
  }

  /** La caja de recepción abierta ahora, si hay (una sola por empresa,
   *  índice de la migración 199). */
  private async turnoAbierto(companyId: number): Promise<number | null> {
    const { data, error } = await this.supabase.client
      .from('turnos_de_caja')
      .select('id')
      .eq('company_id', companyId)
      .eq('caja', 'recepcion')
      .is('cerrada_en', null)
      .maybeSingle();
    if (error) throw error;
    return (data as { id: number } | null)?.id ?? null;
  }

  /**
   * Guarda el pago con la caja abierta en este momento si es de mesón
   * (efectivo o tarjeta). El aviso llega al registrarse el pago en Aloha:
   * «ahora» es la hora del cobro. Un aviso repetido no lo guarda dos veces.
   */
  async guardar(
    companyId: number,
    reserva: ReservaDelPago,
    pago: PagoDeAloha,
  ): Promise<void> {
    const turno = pago.medio ? await this.turnoAbierto(companyId) : null;
    const { error } = await this.supabase.client.from('pagos_de_aloha').upsert(
      [
        {
          company_id: companyId,
          pago_id: pago.pago_id,
          reserva_id: reserva.reserva_id,
          codigo: reserva.codigo,
          huesped: reserva.huesped,
          cabana: reserva.cabana,
          monto: pago.monto,
          metodo: pago.metodo,
          medio: pago.medio,
          registrado_en: new Date().toISOString(),
          turno_de_caja_id: turno,
        },
      ],
      { onConflict: 'company_id,pago_id', ignoreDuplicates: true },
    );
    if (error) throw error;
    this.logger.info(
      `pago de Aloha ${reserva.codigo ?? reserva.reserva_id} (${pago.metodo}) ${turno ? `al turno ${turno}` : 'sin caja'}`,
    );
  }

  /** Aloha avisó que el pago se revirtió: deja de contar en la caja. */
  async revertir(companyId: number, pagoId: string): Promise<void> {
    const { error } = await this.supabase.client
      .from('pagos_de_aloha')
      .update({ revertido_en: new Date().toISOString() })
      .eq('company_id', companyId)
      .eq('pago_id', pagoId)
      .is('revertido_en', null);
    if (error) throw error;
  }
}
