import { Injectable } from '@nestjs/common';
import { SupabaseService } from 'src/supabase/supabase.service';
import type { Canal, Conversacion } from '../tipos';

export type Quieta = Conversacion & { algo_pendiente: boolean };

const TOPE = 200;

/** Lo que mira el reloj de los cierres (migración 272). */
@Injectable()
export class CierraSolaRepository {
  constructor(private readonly supabase: SupabaseService) {}

  /** Los canales con el cierre prendido, de todas las empresas. */
  async canales(): Promise<Canal[]> {
    const { data, error } = await this.supabase.client
      .from('canales_de_conversacion')
      .select('*')
      .eq('cierra_sola', true)
      // Por correo no se le insiste a nadie a las pocas horas (§78).
      .neq('tipo', 'correo')
      .eq('activo', true);
    if (error) throw error;
    return (data ?? []) as Canal[];
  }

  async una(companyId: number, id: number): Promise<Quieta | null> {
    const { data, error } = await this.supabase.client
      .from('bandeja_de_conversaciones')
      .select('*')
      .eq('company_id', companyId)
      .eq('id', id)
      .maybeSingle();
    if (error) throw error;
    return data as unknown as Quieta | null;
  }

  /** Los abiertos donde lo último fue nuestro, desde el más quieto. */
  async quietas(canal: Canal, antesDe: Date): Promise<Quieta[]> {
    const { data, error } = await this.supabase.client
      .from('bandeja_de_conversaciones')
      .select('*')
      .eq('company_id', canal.company_id)
      .eq('canal_id', canal.id)
      .neq('estado', 'cerrada')
      .eq('ultimo_sentido', 'sale')
      .is('espera_equipo_en', null)
      .is('pospuesta_hasta', null)
      .eq('algo_pendiente', false)
      .lte('ultimo_mensaje_en', antesDe.toISOString())
      .order('ultimo_mensaje_en')
      .limit(TOPE);
    if (error) throw error;
    return (data ?? []) as unknown as Quieta[];
  }

  /** Cambia el chat solo si sigue como se miró: si el cliente escribió o
   *  alguien lo tomó entremedio, no se toca. */
  async siSigueIgual(
    companyId: number,
    c: Quieta,
    cambios: Partial<
      Pick<Conversacion, 'estado' | 'recordado_en' | 'sin_leer' | 'vuelve_a'>
    >,
  ): Promise<boolean> {
    let q = this.supabase.client
      .from('conversaciones')
      .update(cambios)
      .eq('id', c.id)
      .eq('company_id', companyId)
      .eq('estado', c.estado)
      .eq('ultimo_mensaje_en', c.ultimo_mensaje_en as string)
      .is('espera_equipo_en', null)
      .is('pospuesta_hasta', null);
    q = c.recordado_en
      ? q.eq('recordado_en', c.recordado_en)
      : q.is('recordado_en', null);
    const { data, error } = await q.select('id');
    if (error) throw error;
    return (data ?? []).length > 0;
  }
}
