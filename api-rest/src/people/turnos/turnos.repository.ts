import { Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { SupabaseService } from 'src/supabase/supabase.service';
import type { JornadaParaConfirmar, RespuestaGuardada } from './turnos';

export interface EnlaceDeTurnos {
  id: number;
  company_id: number;
  person_id: number;
  codigo: string;
  desde: string;
  hasta: string;
  creado_por: string | null;
  creado_en: string;
  enviado_en: string | null;
  abierto_en: string | null;
}

const JORNADA =
  'id, person_id, day, starts_at, ends_at, amount, status, quotation_id, solo_propina, ajuste, quotations(event_type, quotation_status, clients(name)), management_resources(name), people(name, phone, status)';

/** Los links de turnos y sus respuestas (doc 10 §27, migración 246). Todo
 *  filtra por company_id, salvo `porCodigo`: el código ES la puerta, y de él
 *  sale la empresa y la persona. */
@Injectable()
export class TurnosRepository {
  constructor(
    private readonly supabase: SupabaseService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(TurnosRepository.name);
  }

  private get enlaces() {
    return this.supabase.client.from('enlaces_de_turnos');
  }
  private get respuestas() {
    return this.supabase.client.from('respuestas_de_turnos');
  }

  async porCodigo(codigo: string): Promise<EnlaceDeTurnos | null> {
    const { data, error } = await this.enlaces
      .select('*')
      .eq('codigo', codigo)
      .maybeSingle();
    if (error) throw error;
    return data as EnlaceDeTurnos | null;
  }

  async enlacesDe(companyId: number, personas: number[]) {
    if (personas.length === 0) return [];
    const { data, error } = await this.enlaces
      .select('*')
      .eq('company_id', companyId)
      .in('person_id', personas);
    if (error) throw error;
    return (data ?? []) as EnlaceDeTurnos[];
  }

  async guardarEnlaces(filas: Omit<EnlaceDeTurnos, 'id'>[]) {
    if (filas.length === 0) return;
    this.logger.info(`guardarEnlaces ${filas.length}`);
    const { error } = await this.enlaces.upsert(filas, {
      onConflict: 'company_id,person_id',
    });
    if (error) throw error;
  }

  async marcar(
    companyId: number,
    personId: number,
    cambios: Partial<
      Pick<EnlaceDeTurnos, 'enviado_en' | 'abierto_en' | 'hasta'>
    >,
  ) {
    const { error } = await this.enlaces
      .update(cambios)
      .eq('company_id', companyId)
      .eq('person_id', personId);
    if (error) throw error;
  }

  /** Las jornadas freelance con nombre de esos días. La planta no va: su
   *  jornada no se confirma. */
  async jornadas(
    companyId: number,
    desde: string,
    hasta: string,
    personId?: number,
  ) {
    let q = this.supabase.client
      .from('event_staff')
      .select(JORNADA)
      .eq('company_id', companyId)
      .eq('kind', 'freelance')
      .not('person_id', 'is', null)
      .gte('day', desde)
      .lte('day', hasta);
    if (personId !== undefined) q = q.eq('person_id', personId);
    const { data, error } = await q.order('day');
    if (error) throw error;
    return (data ?? []) as unknown as JornadaParaConfirmar[];
  }

  async persona(companyId: number, personId: number) {
    const { data, error } = await this.supabase.client
      .from('people')
      .select('id, name, status')
      .eq('company_id', companyId)
      .eq('id', personId)
      .maybeSingle();
    if (error) throw error;
    return data as { id: number; name: string; status: string | null } | null;
  }

  async respuestasDe(companyId: number, jornadas: number[]) {
    if (jornadas.length === 0) return [];
    const { data, error } = await this.respuestas
      .select('event_staff_id, person_id, respuesta, firma')
      .eq('company_id', companyId)
      .in('event_staff_id', jornadas);
    if (error) throw error;
    return (data ?? []) as RespuestaGuardada[];
  }

  async guardarRespuesta(
    companyId: number,
    r: RespuestaGuardada & { foto: Record<string, unknown> },
  ) {
    const { error } = await this.respuestas.upsert(
      [
        {
          company_id: companyId,
          ...r,
          respondido_en: new Date().toISOString(),
        },
      ],
      { onConflict: 'event_staff_id,person_id' },
    );
    if (error) throw error;
  }

  async borrarRespuesta(companyId: number, jornada: number) {
    const { error } = await this.respuestas
      .delete()
      .eq('company_id', companyId)
      .eq('event_staff_id', jornada);
    if (error) throw error;
  }
}
