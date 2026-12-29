import { Injectable } from '@nestjs/common';
import { SupabaseService } from 'src/supabase/supabase.service';

/** Lo justo de un chat para reconocerlo desde la cotización. */
export interface ChatEncontrado {
  id: number;
  canal_id: number;
  client_id: string | null;
  contacto_nombre: string | null;
  asunto: string | null;
  ultimo_mensaje: string | null;
  ultimo_mensaje_en: string | null;
  ultimo_sentido: 'entra' | 'sale' | null;
}

const DEL_CHAT =
  'id, canal_id, client_id, contacto_nombre, asunto, ultimo_mensaje, ultimo_mensaje_en, ultimo_sentido';
const TOPE = 30;

/** Los chats que se ven dentro de una cotización (doc 28 §98). */
@Injectable()
export class ChatsDeLaCotizacionRepository {
  constructor(private readonly supabase: SupabaseService) {}

  /** Los de su cliente, su teléfono, sus correos y los que la pidieron. Una
   *  consulta por cada dato: así ninguno viaja dentro de un filtro armado. */
  async suyos(
    companyId: number,
    canales: number[],
    de: {
      cotizacion: string;
      cliente: string | null;
      telefono: string | null;
      correos: string[];
    },
  ): Promise<ChatEncontrado[]> {
    const { data: nacidas, error } = await this.supabase.client
      .from('cotizaciones_de_conversacion')
      .select('conversacion_id')
      .eq('company_id', companyId)
      .eq('cotizacion_id', de.cotizacion);
    if (error) throw error;
    const ids = ((nacidas ?? []) as { conversacion_id: number }[]).map(
      (n) => n.conversacion_id,
    );
    const por = async (
      columna: string,
      valores: (string | number | null)[],
    ): Promise<ChatEncontrado[]> => {
      const hay = valores.filter((v) => v !== null);
      if (!hay.length) return [];
      const r = await this.supabase.client
        .from('conversaciones')
        .select(DEL_CHAT)
        .eq('company_id', companyId)
        .in('canal_id', canales)
        .in(columna, hay)
        .order('ultimo_mensaje_en', { ascending: false, nullsFirst: false })
        .limit(TOPE);
      if (r.error) throw r.error;
      return (r.data ?? []) as unknown as ChatEncontrado[];
    };
    const listas = await Promise.all([
      por('id', ids),
      por('client_id', [de.cliente]),
      por('contacto_id_externo', [de.telefono]),
      por('contacto_correo', de.correos),
    ]);
    return [...new Map(listas.flat().map((c) => [c.id, c])).values()];
  }

  /** Para vincular uno a mano: por el nombre, el correo o el teléfono. */
  async buscar(
    companyId: number,
    canales: number[],
    texto: string,
  ): Promise<(ChatEncontrado & { cliente: { name: string } | null })[]> {
    const como = `%${texto.replace(/[\\%_]/g, '\\$&')}%`;
    const digitos = texto.replace(/\D/g, '');
    const por = async (columna: string, valor: string) => {
      const { data, error } = await this.supabase.client
        .from('conversaciones')
        .select(`${DEL_CHAT}, cliente:clients(name)`)
        .eq('company_id', companyId)
        .in('canal_id', canales)
        .ilike(columna, valor)
        .order('ultimo_mensaje_en', { ascending: false, nullsFirst: false })
        .limit(TOPE);
      if (error) throw error;
      return (data ?? []) as unknown as (ChatEncontrado & {
        cliente: { name: string } | null;
      })[];
    };
    const listas = await Promise.all([
      por('contacto_nombre', como),
      por('contacto_correo', como),
      por('asunto', como),
      ...(digitos.length >= 6
        ? [por('contacto_id_externo', `%${digitos}%`)]
        : []),
    ]);
    return [...new Map(listas.flat().map((c) => [c.id, c])).values()];
  }

  /** Lo une a ese cliente, si nadie lo unió antes a otro. */
  async vincular(
    companyId: number,
    chat: number,
    cliente: string,
  ): Promise<boolean> {
    const { data, error } = await this.supabase.client
      .from('conversaciones')
      .update({ client_id: cliente })
      .eq('id', chat)
      .eq('company_id', companyId)
      .is('client_id', null)
      .select('id');
    if (error) throw error;
    return (data ?? []).length > 0;
  }

  async cuantasCotizaciones(
    companyId: number,
    cliente: string,
  ): Promise<number> {
    const { count, error } = await this.supabase.client
      .from('quotations')
      .select('id', { count: 'exact', head: true })
      .eq('company_id', companyId)
      .eq('client_id', cliente);
    if (error) throw error;
    return count ?? 0;
  }
}
