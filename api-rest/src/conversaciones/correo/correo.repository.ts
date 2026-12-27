import { Injectable } from '@nestjs/common';
import { SupabaseService } from 'src/supabase/supabase.service';
import type { Canal, Conversacion } from '../tipos';
import type { CorreoLeido } from './correo-leido';
import { quienEscribe, type Clase, type Veredicto } from './filtro';

export interface CorreoRevisado {
  id: number;
  de: string;
  asunto: string | null;
  clase: Clase;
  motivo: string;
  recibido_en: string;
}

/** Lo que el correo guarda aparte de los chats (migración 278). */
@Injectable()
export class CorreoRepository {
  constructor(private readonly supabase: SupabaseService) {}

  /** Los buzones conectados, de todas las empresas: para el reloj. */
  async canales(): Promise<(Canal & { leido_hasta: string | null })[]> {
    const { data, error } = await this.supabase.client
      .from('canales_de_conversacion')
      .select('*')
      .eq('tipo', 'correo')
      .eq('activo', true)
      .order('id');
    if (error) throw error;
    return (data ?? []) as (Canal & { leido_hasta: string | null })[];
  }

  /** Quien entra a Eventia con ese correo. */
  async quienEntraCon(
    companyId: number,
    correo: string,
  ): Promise<{ id: string; nombre: string } | null> {
    const { data, error } = await this.supabase.client
      .from('user_profiles')
      .select('user_id, full_name')
      .eq('company_id', companyId)
      .ilike('email', correo)
      .maybeSingle();
    if (error) throw error;
    const p = data as { user_id: string; full_name: string | null } | null;
    return p && { id: p.user_id, nombre: p.full_name?.trim() || correo };
  }

  async leidoHasta(canal: Canal, hasta: Date): Promise<void> {
    const { error } = await this.supabase.client
      .from('canales_de_conversacion')
      .update({ leido_hasta: hasta.toISOString(), ultimo_error: null })
      .eq('id', canal.id)
      .eq('company_id', canal.company_id);
    if (error) throw error;
  }

  async anotarError(canal: Canal, motivo: string): Promise<void> {
    const { error } = await this.supabase.client
      .from('canales_de_conversacion')
      .update({ ultimo_error: motivo })
      .eq('id', canal.id)
      .eq('company_id', canal.company_id);
    if (error) throw error;
  }

  /** De estos correos, los que ya pasaron por el filtro. */
  async yaRevisados(canal: Canal, ids: string[]): Promise<Set<string>> {
    const vistos = new Set<string>();
    // De a pocos: el id de Outlook es largo y va en la dirección.
    for (let i = 0; i < ids.length; i += 20) {
      const { data, error } = await this.supabase.client
        .from('correos_revisados')
        .select('id_externo')
        .eq('canal_id', canal.id)
        .in('id_externo', ids.slice(i, i + 20));
      if (error) throw error;
      for (const f of (data ?? []) as { id_externo: string }[])
        vistos.add(f.id_externo);
    }
    return vistos;
  }

  async revisado(canal: Canal, c: CorreoLeido, v: Veredicto): Promise<void> {
    const { error } = await this.supabase.client
      .from('correos_revisados')
      .upsert(
        {
          company_id: canal.company_id,
          canal_id: canal.id,
          id_externo: c.id,
          de: quienEscribe(c),
          asunto: c.asunto.slice(0, 300),
          clase: v.clase,
          motivo: v.motivo,
          recibido_en: c.fecha,
        },
        { onConflict: 'canal_id,id_externo', ignoreDuplicates: true },
      );
    if (error) throw error;
  }

  /** Lo que se quedó en el buzón, lo más nuevo primero. */
  async loQueNoEntro(canal: Canal, desde: Date): Promise<CorreoRevisado[]> {
    const { data, error } = await this.supabase.client
      .from('correos_revisados')
      .select('id, de, asunto, clase, motivo, recibido_en')
      .eq('canal_id', canal.id)
      .eq('company_id', canal.company_id)
      .neq('clase', 'cliente')
      .gte('recibido_en', desde.toISOString())
      .order('recibido_en', { ascending: false })
      .limit(200);
    if (error) throw error;
    return (data ?? []) as CorreoRevisado[];
  }

  async chatDelHilo(canal: Canal, hilo: string): Promise<number | null> {
    const { data, error } = await this.supabase.client
      .from('conversaciones')
      .select('id')
      .eq('canal_id', canal.id)
      .eq('contacto_id_externo', hilo)
      .maybeSingle();
    if (error) throw error;
    return (data as { id: number } | null)?.id ?? null;
  }

  /** Uno que mandó Eventia por su cuenta: queda a nombre de quien lo envió. */
  async ponerAutor(
    canal: Canal,
    chat: number,
    id: string,
    autor: { id: string; nombre: string },
  ): Promise<void> {
    const { error } = await this.supabase.client
      .from('mensajes_de_conversacion')
      .update({
        autor: 'persona',
        autor_id: autor.id,
        autor_nombre: autor.nombre,
      })
      .eq('company_id', canal.company_id)
      .eq('conversacion_id', chat)
      .eq('id_externo', id);
    if (error) throw error;
  }

  async ponerSobre(
    canal: Canal,
    chat: number,
    s: Partial<{
      asunto: string;
      contacto_correo: string;
      contacto_nombre: string;
      copia: string[];
      carpeta: null;
    }>,
  ): Promise<void> {
    const { error } = await this.supabase.client
      .from('conversaciones')
      .update(s)
      .eq('id', chat)
      .eq('company_id', canal.company_id);
    if (error) throw error;
  }

  /** Los cerrados cuyo correo sigue sin guardar, lo más nuevo primero. */
  async porGuardar(canal: Canal): Promise<Conversacion[]> {
    const { data, error } = await this.supabase.client
      .from('bandeja_de_conversaciones')
      .select('*')
      .eq('canal_id', canal.id)
      .eq('company_id', canal.company_id)
      .eq('estado', 'cerrada')
      .is('carpeta', null)
      .order('ultimo_mensaje_en', { ascending: false })
      .limit(20);
    if (error) throw error;
    return (data ?? []) as Conversacion[];
  }

  /** `''`: se queda en la bandeja. Solo si sigue cerrado. */
  async guardadoEn(canal: Canal, chat: number, carpeta: string): Promise<void> {
    const { error } = await this.supabase.client
      .from('conversaciones')
      .update({ carpeta })
      .eq('id', chat)
      .eq('company_id', canal.company_id)
      .eq('estado', 'cerrada');
    if (error) throw error;
  }

  /** Los hilos que tienen su chat, para que nadie más los conteste. */
  async hilosDe(canal: Canal, desde: Date): Promise<string[]> {
    const { data, error } = await this.supabase.client
      .from('conversaciones')
      .select('contacto_id_externo')
      .eq('canal_id', canal.id)
      .eq('company_id', canal.company_id)
      .gte('ultimo_mensaje_en', desde.toISOString())
      .limit(1000);
    if (error) throw error;
    return ((data ?? []) as { contacto_id_externo: string }[]).map(
      (f) => f.contacto_id_externo,
    );
  }

  /** Los ids con que están guardados los correos de un chat. */
  async guardados(companyId: number, chat: number): Promise<Set<string>> {
    const { data, error } = await this.supabase.client
      .from('mensajes_de_conversacion')
      .select('id_externo')
      .eq('conversacion_id', chat)
      .eq('company_id', companyId)
      .not('id_externo', 'is', null);
    if (error) throw error;
    return new Set(
      ((data ?? []) as { id_externo: string }[]).map((f) => f.id_externo),
    );
  }

  /** El correo de verdad detrás de un globo del chat. */
  async idDelMensaje(
    companyId: number,
    chat: number,
    mensaje: number,
  ): Promise<string | null> {
    const { data, error } = await this.supabase.client
      .from('mensajes_de_conversacion')
      .select('id_externo')
      .eq('id', mensaje)
      .eq('conversacion_id', chat)
      .eq('company_id', companyId)
      .maybeSingle();
    if (error) throw error;
    return (data as { id_externo: string | null } | null)?.id_externo ?? null;
  }
}
