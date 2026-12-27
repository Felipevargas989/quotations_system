import { Injectable } from '@nestjs/common';
import type { NotaDeBitacora } from 'src/quotations/seguimiento/elegibles';
import { ESTADOS_CON_SEGUIMIENTO } from 'src/quotations/seguimiento/elegibles';
import { SupabaseService } from 'src/supabase/supabase.service';

export interface CotizacionParaEscribir {
  id: string;
  quotation_number: number;
  quotation_status: string;
  created_at: string | null;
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

export type NotaDeUna = NotaDeBitacora & { id: number; quotation_id: string };

const DE_LA_COTIZACION =
  'id, quotation_number, quotation_status, created_at, event_type, event_date, event_end_date, people_count, client_id, client_contact_id, contact_name, clients(name, email, phone, client_contacts(id, name, email, phone))';
const DE_LA_NOTA =
  'id, quotation_id, created_at, tipo, note, next_contact_date, next_contact_done_at';
const PAGINA = 1000;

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

  /** ¿Hubo mensajes, de cualquiera de los dos, desde entonces? */
  async conversaron(
    chats: number[],
    companyId: number,
    desde: string,
  ): Promise<boolean> {
    if (!chats.length) return false;
    const { data, error } = await this.supabase.client
      .from('mensajes_de_conversacion')
      .select('id')
      .eq('company_id', companyId)
      .in('conversacion_id', chats)
      .neq('estado', 'fallo')
      .gte('enviado_en', desde)
      .limit(1);
    if (error) throw error;
    return (data ?? []).length > 0;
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
