import { Injectable } from '@nestjs/common';
import { SupabaseService } from 'src/supabase/supabase.service';

export type EstadoDeCotizacion =
  | 'preparada'
  | 'armando'
  | 'lista'
  | 'enviando'
  | 'enviada'
  | 'descartada'
  | 'vencida';

/** Lo que BelIA juntó conversando. */
export interface DatosDelEvento {
  tipo_evento: string;
  fecha: string;
  fecha_termino: string | null;
  adultos: number;
  ninos: number;
  alojan: boolean;
  /** Qué quieren, con sus palabras. */
  pedido: string;
  tipo_cliente: string;
  /** El club o grupo, si lo dijo: es el cliente; `nombre`, el contacto. */
  grupo: string | null;
  nombre: string;
  telefono: string | null;
  correo: string | null;
}

/** La de un chat (migración 266), con la cotización de Eventia si ya existe. */
export interface CotizacionDelChat extends DatosDelEvento {
  id: number;
  estado: EstadoDeCotizacion;
  cotizacion_id: string | null;
  /** Por qué no la mandó sola. */
  por_revisar: string[];
  resuelta_en: string | null;
  /** Quién la creó o la mandó; nadie, si fue BelIA. */
  resuelta_por: string | null;
  /** Como está ahora en Eventia: la pudo corregir el equipo. */
  cotizacion: {
    quotation_number: number;
    total_amount: number | string | null;
    quotation_status: string;
    event_date: string | null;
    people_count: number | null;
  } | null;
}

/** Armar y mandar toman un minuto: pasado esto, el motor se cayó. */
const A_MEDIAS_MS = 5 * 60_000;

const TABLA = 'cotizaciones_de_conversacion';
const COLUMNAS =
  'id, estado, tipo_evento, fecha, fecha_termino, adultos, ninos, alojan, pedido, tipo_cliente, grupo, nombre, telefono, correo, cotizacion_id, por_revisar, resuelta_en, resuelta_por, cotizacion:quotations ( quotation_number, total_amount, quotation_status, event_date, people_count )';

@Injectable()
export class CotizacionesDelChatRepository {
  constructor(private readonly supabase: SupabaseService) {}

  /** Guarda la nueva; la que seguía sin crear queda vencida. */
  async guardar(
    companyId: number,
    conversacionId: number,
    mensajeId: number,
    datos: DatosDelEvento,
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

  /** La que sigue a la vista en el chat. */
  async delChat(
    companyId: number,
    conversacionId: number,
  ): Promise<CotizacionDelChat | null> {
    const { data, error } = await this.supabase.client
      .from(TABLA)
      .select(COLUMNAS)
      .eq('company_id', companyId)
      .eq('conversacion_id', conversacionId)
      .in('estado', ['preparada', 'armando', 'lista', 'enviando', 'enviada'])
      .order('id', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    const c = data as unknown as CotizacionDelChat | null;
    if (!c) return null;
    const aMedias =
      (c.estado === 'armando' || c.estado === 'enviando') &&
      Date.now() - Date.parse(c.resuelta_en ?? '') > A_MEDIAS_MS;
    if (aMedias) {
      const desde = c.estado;
      c.estado = c.cotizacion_id ? 'lista' : 'preparada';
      await this.pasar(companyId, conversacionId, c.id, desde, {
        estado: c.estado,
        por_revisar: [
          desde === 'enviando'
            ? 'El envío quedó a medias: mira en el chat si salió.'
            : 'Quedó a medio armar: revísala.',
        ],
      });
    }
    // Salió por otro lado (el correo, la ficha) o la cerraron: ya no está por
    // enviar, y BelIA no dice que la estamos preparando (doc 28 §93).
    if (
      c.estado === 'lista' &&
      c.cotizacion &&
      c.cotizacion.quotation_status !== 'solicitada'
    ) {
      c.estado = 'enviada';
      await this.pasar(companyId, conversacionId, c.id, 'lista', {
        estado: 'enviada',
      });
    }
    // La eliminaron en Eventia: ya no es de este chat.
    return !c.cotizacion && (c.estado === 'lista' || c.estado === 'enviada')
      ? null
      : c;
  }

  /** Cambia el estado solo si sigue en el que se espera: falso si otra
   *  persona llegó antes. */
  async pasar(
    companyId: number,
    conversacionId: number,
    id: number,
    desde: EstadoDeCotizacion,
    cambios: {
      estado: EstadoDeCotizacion;
      cotizacion_id?: string;
      por_revisar?: string[];
      resuelta_por?: string | null;
      resuelta_por_nombre?: string | null;
    },
  ): Promise<boolean> {
    const { data, error } = await this.supabase.client
      .from(TABLA)
      .update({ ...cambios, resuelta_en: new Date().toISOString() })
      .eq('id', id)
      .eq('company_id', companyId)
      .eq('conversacion_id', conversacionId)
      .eq('estado', desde)
      .select('id');
    if (error) throw error;
    return (data?.length ?? 0) > 0;
  }

  /** Los tipos de evento que ofrece el cotizador. */
  async tiposDeEvento(companyId: number): Promise<string[]> {
    const { data, error } = await this.supabase.client
      .from('event_types')
      .select('name, activo')
      .eq('company_id', companyId)
      .order('sort_order', { ascending: true, nullsFirst: false })
      .order('name');
    if (error) throw error;
    return ((data ?? []) as { name: string; activo: boolean | null }[])
      .filter((t) => t.activo !== false)
      .map((t) => t.name);
  }
}
