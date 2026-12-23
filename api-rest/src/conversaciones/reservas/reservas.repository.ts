import { Injectable } from '@nestjs/common';
import { SupabaseService } from 'src/supabase/supabase.service';

export type EstadoDeReserva =
  | 'preparada'
  | 'creando'
  | 'reservada'
  | 'por_revisar'
  | 'descartada'
  | 'vencida';

/** Lo que BelIA deja listo para reservar. */
export interface DatosDeReserva {
  unidad_id: string;
  cabana: string;
  tarifa_id: string;
  tarifa: string;
  llegada: string;
  salida: string;
  personas: number;
  total: number;
  nombre: string;
  apellido: string;
  telefono: string;
  correo: string;
}

/** Una reserva preparada en un chat (migración 262). */
export interface ReservaDelChat extends DatosDeReserva {
  id: number;
  estado: EstadoDeReserva;
  vence_en: string | null;
  resuelta_por_nombre: string | null;
  resuelta_en: string | null;
}

const TABLA = 'reservas_de_conversacion';
const COLUMNAS =
  'id, estado, unidad_id, cabana, tarifa_id, tarifa, llegada, salida, personas, total, nombre, apellido, telefono, correo, vence_en, resuelta_por_nombre, resuelta_en';

@Injectable()
export class ReservasDelChatRepository {
  constructor(private readonly supabase: SupabaseService) {}

  /** Guarda la nueva; la que seguía sin aprobar queda vencida. */
  async guardar(
    companyId: number,
    conversacionId: number,
    mensajeId: number,
    datos: DatosDeReserva,
  ): Promise<void> {
    const { error: alVencer } = await this.supabase.client
      .from(TABLA)
      .update({ estado: 'vencida' })
      .eq('company_id', companyId)
      .eq('conversacion_id', conversacionId)
      .eq('estado', 'preparada')
      .lt('mensaje_id', mensajeId);
    if (alVencer) throw alVencer;
    const { error } = await this.supabase.client.from(TABLA).upsert(
      {
        ...datos,
        company_id: companyId,
        conversacion_id: conversacionId,
        mensaje_id: mensajeId,
      },
      { onConflict: 'conversacion_id,mensaje_id', ignoreDuplicates: true },
    );
    if (error) throw error;
  }

  /** La última que sigue a la vista en el chat. */
  async delChat(
    companyId: number,
    conversacionId: number,
  ): Promise<ReservaDelChat | null> {
    const { data, error } = await this.supabase.client
      .from(TABLA)
      .select(COLUMNAS)
      .eq('company_id', companyId)
      .eq('conversacion_id', conversacionId)
      .in('estado', ['preparada', 'creando', 'reservada', 'por_revisar'])
      .order('id', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    return data as unknown as ReservaDelChat | null;
  }

  /** Cambia el estado solo si sigue en el que se espera: null si otra
   *  persona llegó antes. */
  async pasar(
    companyId: number,
    conversacionId: number,
    id: number,
    desde: EstadoDeReserva,
    cambios: {
      estado: EstadoDeReserva;
      aloha_reserva_id?: string;
      vence_en?: string;
      resuelta_por?: string;
      resuelta_por_nombre?: string | null;
    },
  ): Promise<ReservaDelChat | null> {
    const { data, error } = await this.supabase.client
      .from(TABLA)
      .update({ ...cambios, resuelta_en: new Date().toISOString() })
      .eq('id', id)
      .eq('company_id', companyId)
      .eq('conversacion_id', conversacionId)
      .eq('estado', desde)
      .select(COLUMNAS)
      .maybeSingle();
    if (error) throw error;
    return data as unknown as ReservaDelChat | null;
  }
}
