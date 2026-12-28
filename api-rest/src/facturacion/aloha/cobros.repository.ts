import { Injectable } from '@nestjs/common';
import type { QuienCobra } from 'src/aloha/canales';
import { SupabaseService } from 'src/supabase/supabase.service';
import type { PagoRegistrado } from './cobro';
import type { ConceptoCobrado } from './conceptos';

const COLUMNAS =
  'id, reserva_id, monto, medio, registrado_en, registrado_por_nombre, turno_de_caja_id, conceptos, origen, entrada, motivo';

export interface PagoNuevo {
  company_id: number;
  pago_id: string;
  reserva_id: string;
  codigo: string | null;
  huesped: string | null;
  cabana: string | null;
  monto: number;
  medio: string;
  turno_de_caja_id: number;
  registrado_por: string | null;
  registrado_por_nombre: string | null;
  /** Qué se cobró (migración 253); nulo, todo alojamiento. */
  conceptos: ConceptoCobrado[] | null;
}

/** Los pagos de cabañas que registra recepción (`pagos_de_aloha` con origen
 *  «eventia») y quién cobra cada canal (migración 251, doc 26 §7). */
@Injectable()
export class CobrosRepository {
  constructor(private readonly supabase: SupabaseService) {}

  private get db() {
    return this.supabase.client;
  }

  /** Lo que pagó el huésped, sin lo quitado: lo que registró recepción y lo
   *  que entró solo desde Aloha (§7.5), sume o no todavía en una caja. Lo
   *  que ya estaba registrado a mano no viene dos veces. */
  async pagos(
    companyId: number,
    reservas: string[],
  ): Promise<PagoRegistrado[]> {
    if (!reservas.length) return [];
    const { data, error } = await this.db
      .from('pagos_de_aloha')
      .select(COLUMNAS)
      .eq('company_id', companyId)
      .or(
        'origen.eq.eventia,entrada.in.(en_caja,sin_caja,por_revisar,descartado)',
      )
      .is('revertido_en', null)
      .in('reserva_id', reservas)
      .order('registrado_en', { ascending: true });
    if (error) throw error;
    return ((data ?? []) as PagoRegistrado[]).map((p) => ({
      ...p,
      monto: Number(p.monto),
    }));
  }

  async pago(companyId: number, id: number): Promise<PagoRegistrado | null> {
    const { data, error } = await this.db
      .from('pagos_de_aloha')
      .select(COLUMNAS)
      .eq('company_id', companyId)
      .eq('origen', 'eventia')
      .is('revertido_en', null)
      .eq('id', id)
      .maybeSingle();
    if (error) throw error;
    return (data as PagoRegistrado | null) ?? null;
  }

  /** Falso si esa llave ya se había registrado (doble clic). */
  async registrar(p: PagoNuevo): Promise<boolean> {
    const { data, error } = await this.db
      .from('pagos_de_aloha')
      .upsert(
        [
          {
            ...p,
            metodo: p.medio,
            origen: 'eventia',
            registrado_en: new Date().toISOString(),
          },
        ],
        { onConflict: 'company_id,pago_id', ignoreDuplicates: true },
      )
      .select('id');
    if (error) throw error;
    return (data ?? []).length > 0;
  }

  /** No se borra: deja de contar, con quién y cuándo. */
  async quitar(
    companyId: number,
    id: number,
    quien: string | null,
  ): Promise<void> {
    const { error } = await this.db
      .from('pagos_de_aloha')
      .update({
        revertido_en: new Date().toISOString(),
        revertido_por_nombre: quien,
      })
      .eq('company_id', companyId)
      .eq('origen', 'eventia')
      .eq('id', id)
      .is('revertido_en', null);
    if (error) throw error;
  }

  async reglas(companyId: number): Promise<Map<string, QuienCobra>> {
    const { data, error } = await this.db
      .from('cobro_por_canal')
      .select('canal, quien')
      .eq('company_id', companyId);
    if (error) throw error;
    return new Map(
      ((data ?? []) as { canal: string; quien: QuienCobra }[]).map((r) => [
        r.canal,
        r.quien,
      ]),
    );
  }

  async ponerRegla(
    companyId: number,
    canal: string,
    quien: QuienCobra | null,
    nombre: string | null,
  ): Promise<void> {
    const tabla = this.db.from('cobro_por_canal');
    const { error } = quien
      ? await tabla.upsert(
          [
            {
              company_id: companyId,
              canal,
              quien,
              cambiado_por_nombre: nombre,
              cambiado_en: new Date().toISOString(),
            },
          ],
          { onConflict: 'company_id,canal' },
        )
      : await tabla.delete().eq('company_id', companyId).eq('canal', canal);
    if (error) throw error;
  }
}
