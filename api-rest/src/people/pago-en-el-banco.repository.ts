import { BadRequestException, Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { SupabaseService } from 'src/supabase/supabase.service';

/**
 * LAS ESCRITURAS DE «SELECCIONADA EN EL BANCO» (doc 10 §22, migración
 * 233). Solo `payroll_people` de UNA nómina, siempre con su empresa: la
 * llave única de esa tabla no incluye `company_id` (revisión del 16-08),
 * así que el filtro de empresa va en cada escritura.
 */
@Injectable()
export class PagoEnElBancoRepository {
  constructor(
    private readonly supabase: SupabaseService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(PagoEnElBancoRepository.name);
  }

  /** Pone (o borra, con null) la hora de selección de esas personas. */
  async marcarSeleccion(
    companyId: number,
    payrollId: number,
    personIds: number[],
    selectedAt: string | null,
  ): Promise<void> {
    if (personIds.length === 0) return;
    const { error } = await this.supabase.client
      .from('payroll_people')
      .update({ selected_at: selectedAt })
      .eq('company_id', companyId)
      .eq('payroll_id', payrollId)
      .in('person_id', personIds);
    if (error) throw error;
  }

  /**
   * «Pagos procesados»: un solo UPDATE, todas con la misma hora.
   * Solo toca las que siguen seleccionadas: si otra pestaña soltó a
   * alguien entre medio, ese no se paga.
   */
  async aprobarSeleccionadas(
    companyId: number,
    payrollId: number,
    personIds: number[],
    paidAt: string,
  ): Promise<number[]> {
    if (personIds.length === 0) return [];
    const { data, error } = await this.supabase.client
      .from('payroll_people')
      .update({
        jornada_paid: true,
        propina_paid: true,
        paid_at: paidAt,
        selected_at: null,
      })
      .eq('company_id', companyId)
      .eq('payroll_id', payrollId)
      .in('person_id', personIds)
      .not('selected_at', 'is', null)
      .select('person_id');
    if (error) throw error;
    return ((data ?? []) as { person_id: number }[]).map((f) => f.person_id);
  }

  /** Reabrir (doc 10 §29): todo o nada en la base, migración 270. */
  async reabrirNomina(
    companyId: number,
    payrollId: number,
    quien: { id: string; nombre: string },
  ): Promise<{ personas: number; total: number }> {
    const { data, error } = await this.supabase.client.rpc('reabrir_nomina', {
      p_company_id: companyId,
      p_payroll_id: payrollId,
      p_usuario_id: quien.id,
      p_usuario: quien.nombre,
    });
    // P0001 = una de las reglas de la función: su mensaje es para la persona.
    if (error?.code === 'P0001') throw new BadRequestException(error.message);
    if (error) throw error;
    return data as { personas: number; total: number };
  }
}
