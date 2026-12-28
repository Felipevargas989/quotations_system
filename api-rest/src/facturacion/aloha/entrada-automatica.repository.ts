import { Injectable } from '@nestjs/common';
import { PAGO_ANULADO, PAGO_REGISTRADO } from 'src/aloha/aloha.service';
import { SupabaseService } from 'src/supabase/supabase.service';
import type { PagoGuardado } from './entrada-automatica';

export interface AvisoDePago {
  evento: string;
  cuerpo: string;
  recibido_en: string;
}

/** Un pago de Aloha que decide quien revisa, para mostrarlo en su cierre. */
export interface PagoPorDecidir extends PagoGuardado {
  codigo: string | null;
  huesped: string | null;
  cabana: string | null;
}

export type PagoDeAlohaNuevo = Pick<
  PagoPorDecidir,
  | 'pago_id'
  | 'reserva_id'
  | 'codigo'
  | 'huesped'
  | 'cabana'
  | 'monto'
  | 'metodo'
  | 'medio'
  | 'registrado_en'
  | 'pagado_el'
  | 'turno_de_caja_id'
  | 'entrada'
  | 'motivo'
>;

const COLUMNAS =
  'id, pago_id, origen, reserva_id, monto, metodo, medio, partes, conceptos, registrado_en, pagado_el, turno_de_caja_id, revertido_en, entrada, motivo, anulacion, codigo, huesped, cabana';
/** Los que van en un `in (...)`: que la dirección no se haga eterna. */
const TROZO = 100;
/** Lo que se lee de los avisos de una vez, el tope de la base. */
const PAGINA = 1000;

const comoPago = (p: PagoPorDecidir): PagoPorDecidir => ({
  ...p,
  monto: Number(p.monto),
});

/** Los pagos que entran solos desde Aloha (migración 288, doc 26 §7.5). */
@Injectable()
export class EntradaAutomaticaRepository {
  constructor(private readonly supabase: SupabaseService) {}

  private get tabla() {
    return this.supabase.client.from('pagos_de_aloha');
  }

  /** Los avisos de pagos con firma válida, en el orden en que llegaron. */
  async avisos(companyId: number, desde: string): Promise<AvisoDePago[]> {
    const { data, error } = await this.supabase.client
      .from('avisos_de_aloha')
      .select('evento, cuerpo, recibido_en')
      .eq('company_id', companyId)
      .eq('firma', 'valida')
      .in('evento', [PAGO_REGISTRADO, PAGO_ANULADO])
      .gte('recibido_en', desde)
      .order('recibido_en', { ascending: true })
      .limit(PAGINA);
    if (error) throw error;
    return (data ?? []) as AvisoDePago[];
  }

  async porPagoId(companyId: number, ids: string[]): Promise<PagoPorDecidir[]> {
    const filas: PagoPorDecidir[] = [];
    for (let i = 0; i < ids.length; i += TROZO) {
      const { data, error } = await this.tabla
        .select(COLUMNAS)
        .eq('company_id', companyId)
        .eq('origen', 'aloha')
        .in('pago_id', ids.slice(i, i + TROZO));
      if (error) throw error;
      filas.push(...((data ?? []) as PagoPorDecidir[]).map(comoPago));
    }
    return filas;
  }

  async uno(companyId: number, id: number): Promise<PagoPorDecidir | null> {
    const { data, error } = await this.tabla
      .select(COLUMNAS)
      .eq('company_id', companyId)
      .eq('origen', 'aloha')
      .is('revertido_en', null)
      .eq('id', id)
      .maybeSingle();
    if (error) throw error;
    return data ? comoPago(data as PagoPorDecidir) : null;
  }

  /** Todos los de una reserva, también los quitados y los anulados. */
  async deLaReserva(
    companyId: number,
    reservaId: string,
  ): Promise<PagoPorDecidir[]> {
    const { data, error } = await this.tabla
      .select(COLUMNAS)
      .eq('company_id', companyId)
      .eq('reserva_id', reservaId)
      .order('registrado_en', { ascending: true });
    if (error) throw error;
    return ((data ?? []) as PagoPorDecidir[]).map(comoPago);
  }

  /** Las transferencias que Aloha tiene de esas reservas. */
  async transferencias(
    companyId: number,
    reservaIds: string[],
  ): Promise<PagoPorDecidir[]> {
    const filas: PagoPorDecidir[] = [];
    for (let i = 0; i < reservaIds.length; i += TROZO) {
      const { data, error } = await this.tabla
        .select(COLUMNAS)
        .eq('company_id', companyId)
        .eq('origen', 'aloha')
        .eq('medio', 'transferencia')
        .in('reserva_id', reservaIds.slice(i, i + TROZO));
      if (error) throw error;
      filas.push(...((data ?? []) as PagoPorDecidir[]).map(comoPago));
    }
    return filas;
  }

  /** Falso si ya estaba (dos avisos a la vez). */
  async guardar(companyId: number, p: PagoDeAlohaNuevo): Promise<boolean> {
    const { data, error } = await this.tabla
      .upsert([{ company_id: companyId, origen: 'aloha', ...p }], {
        onConflict: 'company_id,pago_id',
        ignoreDuplicates: true,
      })
      .select('id');
    if (error) throw error;
    return (data ?? []).length > 0;
  }

  /** Cambia un pago de Aloha que siga vivo; falso si ya no lo estaba. */
  async cambiar(
    companyId: number,
    id: number,
    cambio: Partial<
      Pick<
        PagoGuardado,
        | 'entrada'
        | 'motivo'
        | 'anulacion'
        | 'turno_de_caja_id'
        | 'medio'
        | 'revertido_en'
      >
    > & { revertido_por_nombre?: string | null },
  ): Promise<boolean> {
    const { data, error } = await this.tabla
      .update(cambio)
      .eq('company_id', companyId)
      .eq('origen', 'aloha')
      .eq('id', id)
      .is('revertido_en', null)
      .select('id');
    if (error) throw error;
    return (data ?? []).length > 0;
  }

  /** Los que esperan decisión en esos cierres. */
  async porDecidir(
    companyId: number,
    turnoIds: number[],
  ): Promise<PagoPorDecidir[]> {
    if (!turnoIds.length) return [];
    const { data, error } = await this.tabla
      .select(COLUMNAS)
      .eq('company_id', companyId)
      .eq('origen', 'aloha')
      .in('turno_de_caja_id', turnoIds)
      .is('revertido_en', null)
      .or('entrada.eq.por_revisar,anulacion.eq.pendiente')
      .order('registrado_en', { ascending: true });
    if (error) throw error;
    return ((data ?? []) as PagoPorDecidir[]).map(comoPago);
  }

  /** Los que llegaron con la caja cerrada y todavía no tienen turno. */
  async sinCaja(companyId: number): Promise<PagoPorDecidir[]> {
    const { data, error } = await this.tabla
      .select(COLUMNAS)
      .eq('company_id', companyId)
      .eq('origen', 'aloha')
      .is('turno_de_caja_id', null)
      .is('revertido_en', null)
      .in('entrada', ['sin_caja', 'por_revisar'])
      .order('registrado_en', { ascending: true });
    if (error) throw error;
    return ((data ?? []) as PagoPorDecidir[]).map(comoPago);
  }
}
