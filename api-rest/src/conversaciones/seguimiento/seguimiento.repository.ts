import { Injectable } from '@nestjs/common';
import type { NotaDeBitacora } from 'src/quotations/seguimiento/elegibles';
import { ESTADOS_CON_SEGUIMIENTO } from 'src/quotations/seguimiento/elegibles';
import { SupabaseService } from 'src/supabase/supabase.service';
import type { TipoDeCanal } from '../meta/entrada';
import { correoDeVerdad } from '../simulado';

export interface CotizacionParaEscribir {
  id: string;
  quotation_number: number;
  quotation_status: string;
  created_at: string | null;
  sent_at: string | null;
  event_type: string | null;
  event_date: string | null;
  event_end_date: string | null;
  people_count: number | null;
  client_id: string | null;
  client_contact_id: number | null;
  contact_name: string | null;
  clients: {
    name: string | null;
    email: string | null;
    phone: string | null;
    client_contacts:
      | {
          id: number;
          name: string | null;
          email: string | null;
          phone: string | null;
        }[]
      | null;
  } | null;
}

export interface ChatDelCliente {
  id: number;
  client_id: string | null;
  contacto_id_externo: string;
  contacto_correo: string | null;
  ultimo_del_cliente_en: string;
  canal: {
    tipo: TipoDeCanal;
    personal: boolean | null;
    solo_para: string[] | null;
  };
}

export interface ChatQueContesto extends ChatDelCliente {
  company_id: number;
  ultimo_sentido: 'entra' | 'sale' | null;
  ultimo_mensaje_en: string;
  espera_equipo_en: string | null;
}

export type NotaDeUna = NotaDeBitacora & { id: number; quotation_id: string };

const DE_LA_COTIZACION =
  'id, quotation_number, quotation_status, created_at, sent_at, event_type, event_date, event_end_date, people_count, client_id, client_contact_id, contact_name, clients(name, email, phone, client_contacts(id, name, email, phone))';
const DE_LA_NOTA =
  'id, quotation_id, created_at, tipo, note, author_name, next_contact_date, next_contact_done_at';
const DEL_CHAT =
  'id, client_id, contacto_id_externo, contacto_correo, ultimo_del_cliente_en, canal:canales_de_conversacion!inner(tipo, personal, solo_para)';
const PAGINA = 1000;

/** En producción, los ensayos de Bela no son clientes. */
const sinEnsayos = <T extends ChatDelCliente>(chats: T[]): T[] =>
  correoDeVerdad() ? chats.filter((c) => c.canal.tipo !== 'prueba') : chats;

/** Lo que lee el seguimiento por WhatsApp (doc 28 §90). */
@Injectable()
export class SeguimientoPorWhatsappRepository {
  constructor(private readonly supabase: SupabaseService) {}

  async cotizacion(
    id: string,
    companyId: number,
  ): Promise<CotizacionParaEscribir | null> {
    const { data, error } = await this.supabase.client
      .from('quotations')
      .select(DE_LA_COTIZACION)
      .eq('id', id)
      .eq('company_id', companyId)
      .maybeSingle();
    if (error) throw error;
    return data as unknown as CotizacionParaEscribir | null;
  }

  async porNumero(
    numero: number,
    companyId: number,
  ): Promise<CotizacionParaEscribir | null> {
    const { data, error } = await this.supabase.client
      .from('quotations')
      .select(DE_LA_COTIZACION)
      .eq('quotation_number', numero)
      .eq('company_id', companyId)
      .maybeSingle();
    if (error) throw error;
    return data as unknown as CotizacionParaEscribir | null;
  }

  /** Las enviadas y en negociación. */
  async vivas(companyId: number): Promise<CotizacionParaEscribir[]> {
    const { data, error } = await this.supabase.client
      .from('quotations')
      .select(DE_LA_COTIZACION)
      .eq('company_id', companyId)
      .eq('request_type', 'cotizacion')
      .in('quotation_status', ESTADOS_CON_SEGUIMIENTO)
      .order('quotation_number')
      .limit(PAGINA);
    if (error) throw error;
    return (data ?? []) as unknown as CotizacionParaEscribir[];
  }

  /** Las que se le enviaron: las de su cliente y la que nació en ese chat. */
  async enviadasDelChat(
    companyId: number,
    chatId: number,
    clientId: string | null,
  ): Promise<CotizacionParaEscribir[]> {
    const { data: nacidas, error: alLeer } = await this.supabase.client
      .from('cotizaciones_de_conversacion')
      .select('cotizacion_id')
      .eq('company_id', companyId)
      .eq('conversacion_id', chatId)
      .not('cotizacion_id', 'is', null);
    if (alLeer) throw alLeer;
    const ids = ((nacidas ?? []) as { cotizacion_id: string }[]).map(
      (c) => c.cotizacion_id,
    );
    const suyas = [
      ids.length && `id.in.(${ids.join(',')})`,
      clientId && `client_id.eq.${clientId}`,
    ].filter(Boolean);
    if (!suyas.length) return [];
    const { data, error } = await this.supabase.client
      .from('quotations')
      .select(DE_LA_COTIZACION)
      .eq('company_id', companyId)
      .eq('request_type', 'cotizacion')
      .eq('quotation_status', 'enviada')
      .or(suyas.join(','));
    if (error) throw error;
    return (data ?? []) as unknown as CotizacionParaEscribir[];
  }

  async notas(ids: string[], companyId: number): Promise<NotaDeUna[]> {
    const todas: NotaDeUna[] = [];
    // De a 100: la lista de ids viaja en la dirección.
    for (let i = 0; i < ids.length; i += 100)
      for (let desde = 0; ; desde += PAGINA) {
        const { data, error } = await this.supabase.client
          .from('quotation_followups')
          .select(DE_LA_NOTA)
          .eq('company_id', companyId)
          .in('quotation_id', ids.slice(i, i + 100))
          .order('id')
          .range(desde, desde + PAGINA - 1);
        if (error) throw error;
        todas.push(...((data ?? []) as NotaDeUna[]));
        if ((data ?? []).length < PAGINA) break;
      }
    return todas;
  }

  /** Sus chats por WhatsApp, en cualquiera de los números. */
  async chats(
    telefono: string,
    companyId: number,
  ): Promise<
    {
      id: number;
      canal_id: number;
      asignada_a: string | null;
      ultimo_del_cliente_en: string | null;
    }[]
  > {
    const { data, error } = await this.supabase.client
      .from('conversaciones')
      .select('id, canal_id, asignada_a, ultimo_del_cliente_en')
      .eq('company_id', companyId)
      .eq('contacto_id_externo', telefono);
    if (error) throw error;
    return data ?? [];
  }

  /** Los chats donde escribió alguien desde entonces, el más nuevo primero. */
  async escribieron(
    companyId: number,
    desde: string,
  ): Promise<ChatDelCliente[]> {
    const { data, error } = await this.supabase.client
      .from('conversaciones')
      .select(DEL_CHAT)
      .eq('company_id', companyId)
      .gte('ultimo_del_cliente_en', desde)
      .order('ultimo_del_cliente_en', { ascending: false })
      .limit(PAGINA);
    if (error) throw error;
    return sinEnsayos((data ?? []) as unknown as ChatDelCliente[]);
  }

  /** Los que escribieron hace poco, de todas las empresas: es para el reloj.
   *  El buzón de una persona no se lee (§78). */
  async recientes(desde: string): Promise<ChatQueContesto[]> {
    const { data, error } = await this.supabase.client
      .from('conversaciones')
      .select(
        `${DEL_CHAT}, company_id, ultimo_sentido, ultimo_mensaje_en, espera_equipo_en`,
      )
      .gte('ultimo_del_cliente_en', desde)
      .order('ultimo_del_cliente_en')
      .limit(PAGINA);
    if (error) throw error;
    return sinEnsayos((data ?? []) as unknown as ChatQueContesto[]).filter(
      (c) => !c.canal.personal && !c.canal.solo_para,
    );
  }

  /** Dónde espera el borrador de antes, por cotización (doc 18 §9). */
  async borradores(
    companyId: number,
    desde: string,
  ): Promise<Map<string, string>> {
    const { data, error } = await this.supabase.client
      .from('seguimientos_con_ia')
      .select('quotation_id, buzon')
      .eq('company_id', companyId)
      .eq('estado', 'borrador')
      .gte('created_at', desde);
    if (error) throw error;
    return new Map(
      ((data ?? []) as { quotation_id: string; buzon: string }[]).map((b) => [
        b.quotation_id,
        b.buzon,
      ]),
    );
  }

  /** Los que Meta aceptó y después avisó que no llegaron. */
  async fallidos(
    companyId: number,
    desde: string,
  ): Promise<{ texto: string; error: string | null; created_at: string }[]> {
    const { data, error } = await this.supabase.client
      .from('mensajes_de_conversacion')
      .select('texto, error, created_at')
      .eq('company_id', companyId)
      .eq('sentido', 'sale')
      .eq('estado', 'fallo')
      .gte('created_at', desde)
      .like('texto', '%por tu consulta sobre la cotización N° %');
    if (error) throw error;
    return (data ?? []) as {
      texto: string;
      error: string | null;
      created_at: string;
    }[];
  }
}
