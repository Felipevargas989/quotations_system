import { Injectable } from '@nestjs/common';
import { SupabaseService } from 'src/supabase/supabase.service';
import type { FilaDePago, MarcaDePago } from './mis-pagos';

/** Lo que lee el link del trabajador para «Mis pagos» (doc 10 §27.1). Todo
 *  filtra por empresa Y persona. */
@Injectable()
export class MisPagosRepository {
  constructor(private readonly supabase: SupabaseService) {}

  /** Todas sus jornadas, pasadas y por venir, también las de planta: su
   *  propina puede venir en una transferencia. Sin el cliente: la
   *  página no lo muestra, así que ni se lee. */
  async historial(companyId: number, personId: number) {
    const { data, error } = await this.supabase.client
      .from('event_staff')
      .select(
        'id, person_id, kind, day, starts_at, ends_at, amount, status, quotation_id, solo_propina, ajuste, tip_amount, payroll_id, tip_payroll_id, monto_pagado, propina_pagada, quotations(quotation_status), management_resources(name)',
      )
      .eq('company_id', companyId)
      .eq('person_id', personId)
      .order('day');
    if (error) throw error;
    return (data ?? []) as unknown as FilaDePago[];
  }

  async marcas(companyId: number, personId: number) {
    const { data, error } = await this.supabase.client
      .from('payroll_people')
      .select('payroll_id, jornada_paid, propina_paid, paid_at')
      .eq('company_id', companyId)
      .eq('person_id', personId);
    if (error) throw error;
    return (data ?? []) as MarcaDePago[];
  }

  async rutDe(companyId: number, personId: number) {
    const { data, error } = await this.supabase.client
      .from('people')
      .select('rut')
      .eq('company_id', companyId)
      .eq('id', personId)
      .maybeSingle();
    if (error) throw error;
    return (data as { rut: string | null } | null)?.rut ?? null;
  }

  /** Gasta un intento ANTES de mirar la clave; false = está bloqueado. */
  async gastarIntento(enlaceId: number) {
    const { data, error } = await this.supabase.client.rpc(
      'gastar_intento_de_clave',
      { p_enlace: enlaceId },
    );
    if (error) throw error;
    return data === true;
  }

  async claveCorrecta(companyId: number, enlaceId: number) {
    const { error } = await this.supabase.client
      .from('enlaces_de_turnos')
      .update({ clave_fallos: 0, clave_bloqueada_hasta: null })
      .eq('company_id', companyId)
      .eq('id', enlaceId);
    if (error) throw error;
  }
}
