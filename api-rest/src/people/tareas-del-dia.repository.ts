import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { SupabaseService } from 'src/supabase/supabase.service';

export interface TareasDeLaPersona {
  person_id: number;
  tareas_am: string | null;
  tareas_pm: string | null;
}

/**
 * LAS TAREAS DEL PLAN DEL DÍA (doc 10 §21, migración 231). Fuera de
 * `event_staff` a propósito: no son la jornada (horario y monto) ni
 * pasan por el candado de lo liquidado. Todo filtra por company_id.
 */
@Injectable()
export class TareasDelDiaRepository {
  constructor(
    private readonly supabase: SupabaseService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(TareasDelDiaRepository.name);
  }

  private falla(donde: string, error: { message?: string } | null) {
    if (!error) return;
    this.logger.error(`${donde}: ${error.message ?? String(error)}`);
    throw new InternalServerErrorException('No se pudieron guardar las tareas');
  }

  async delDia(companyId: number, fecha: string) {
    const [personas, generales] = await Promise.all([
      this.supabase.client
        .from('tareas_de_la_persona')
        .select('person_id, tareas_am, tareas_pm')
        .eq('company_id', companyId)
        .eq('fecha', fecha),
      this.supabase.client
        .from('tareas_generales_del_dia')
        .select('texto')
        .eq('company_id', companyId)
        .eq('fecha', fecha)
        .maybeSingle(),
    ]);
    this.falla('delDia personas', personas.error);
    this.falla('delDia generales', generales.error);
    return {
      personas: (personas.data ?? []) as TareasDeLaPersona[],
      generales: (generales.data as { texto?: string } | null)?.texto ?? null,
    };
  }

  async esPersonaDeLaEmpresa(companyId: number, personId: number) {
    const { data, error } = await this.supabase.client
      .from('people')
      .select('id')
      .eq('company_id', companyId)
      .eq('id', personId)
      .maybeSingle();
    this.falla('esPersonaDeLaEmpresa', error);
    return data != null;
  }

  /** Guarda (o borra, si las dos van vacías) las tareas de una persona. */
  async guardarDeLaPersona(
    companyId: number,
    fecha: string,
    t: TareasDeLaPersona,
    usuario: string | null,
  ) {
    const tabla = () => this.supabase.client.from('tareas_de_la_persona');
    if (t.tareas_am === null && t.tareas_pm === null) {
      const { error } = await tabla()
        .delete()
        .eq('company_id', companyId)
        .eq('fecha', fecha)
        .eq('person_id', t.person_id);
      return this.falla('borrar tareas', error);
    }
    const { data: hay, error: e1 } = await tabla()
      .select('id')
      .eq('company_id', companyId)
      .eq('fecha', fecha)
      .eq('person_id', t.person_id)
      .maybeSingle();
    this.falla('buscar tareas', e1);
    const valores = {
      tareas_am: t.tareas_am,
      tareas_pm: t.tareas_pm,
      actualizado_por: usuario,
      actualizado_en: new Date().toISOString(),
    };
    const { error } = hay
      ? await tabla()
          .update(valores)
          .eq('company_id', companyId)
          .eq('id', (hay as { id: number }).id)
      : await tabla().insert([
          { company_id: companyId, fecha, person_id: t.person_id, ...valores },
        ]);
    this.falla('guardar tareas', error);
  }

  /** Guarda (o borra, si va vacío) el recuadro de tareas generales. */
  async guardarGenerales(
    companyId: number,
    fecha: string,
    texto: string | null,
    usuario: string | null,
  ) {
    const tabla = () => this.supabase.client.from('tareas_generales_del_dia');
    const { error: e0 } = await tabla()
      .delete()
      .eq('company_id', companyId)
      .eq('fecha', fecha);
    this.falla('borrar generales', e0);
    if (texto === null) return;
    const { error } = await tabla().insert([
      {
        company_id: companyId,
        fecha,
        texto,
        actualizado_por: usuario,
        actualizado_en: new Date().toISOString(),
      },
    ]);
    this.falla('guardar generales', error);
  }
}
