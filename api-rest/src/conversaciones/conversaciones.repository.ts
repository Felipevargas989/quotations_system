import { Injectable } from '@nestjs/common';
import { SupabaseService } from 'src/supabase/supabase.service';
import {
  resumenDe,
  type Adjunto,
  type MensajeQueLlega,
  type TipoDeCanal,
} from './meta/entrada';

export type EstadoDeConversacion = 'belia' | 'persona' | 'cerrada';

/** Un canal conectado (migración 256). `llave_cifrada` no sale del motor. */
export interface Canal {
  id: number;
  company_id: number;
  tipo: TipoDeCanal;
  nombre: string;
  id_externo: string;
  pagina_id: string | null;
  llave_cifrada: string | null;
  activo: boolean;
  ultimo_error: string | null;
}

export interface Conversacion {
  id: number;
  canal_id: number;
  contacto_id_externo: string;
  contacto_nombre: string | null;
  estado: EstadoDeConversacion;
  sin_leer: number;
  ultimo_mensaje: string | null;
  ultimo_mensaje_en: string | null;
  ultimo_sentido: 'entra' | 'sale' | null;
  ultimo_del_cliente_en: string | null;
  created_at: string;
}

export interface Mensaje {
  id: number;
  sentido: 'entra' | 'sale';
  autor: 'cliente' | 'persona' | 'belia' | 'afuera';
  autor_nombre: string | null;
  texto: string | null;
  adjuntos: Adjunto[];
  estado: 'recibido' | 'enviando' | 'enviado' | 'fallo' | 'borrado';
  error: string | null;
  enviado_en: string;
}

const DE_LA_CONVERSACION =
  'id, canal_id, contacto_id_externo, contacto_nombre, estado, sin_leer, ultimo_mensaje, ultimo_mensaje_en, ultimo_sentido, ultimo_del_cliente_en, created_at';
const DEL_MENSAJE =
  'id, sentido, autor, autor_nombre, texto, adjuntos, estado, error, enviado_en';
const TOPE_DE_CHATS = 200;
const TOPE_DE_MENSAJES = 200;

/** La única pieza que toca las tablas de Conversaciones (doc 28 §5.1). */
@Injectable()
export class ConversacionesRepository {
  constructor(private readonly supabase: SupabaseService) {}

  // ---- Canales ----

  async canalDe(tipo: TipoDeCanal, idExterno: string): Promise<Canal | null> {
    const { data, error } = await this.supabase.client
      .from('canales_de_conversacion')
      .select('*')
      .eq('tipo', tipo)
      .eq('id_externo', idExterno)
      .maybeSingle();
    if (error) throw error;
    return data as Canal | null;
  }

  async canales(companyId: number): Promise<Canal[]> {
    const { data, error } = await this.supabase.client
      .from('canales_de_conversacion')
      .select('*')
      .eq('company_id', companyId)
      .order('id');
    if (error) throw error;
    return (data ?? []) as Canal[];
  }

  async guardarCanal(
    canal: Omit<Canal, 'id' | 'activo' | 'ultimo_error'> & {
      conectado_por_nombre: string | null;
    },
  ): Promise<void> {
    const { error } = await this.supabase.client
      .from('canales_de_conversacion')
      .upsert(
        {
          ...canal,
          activo: true,
          ultimo_error: null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'tipo,id_externo' },
      );
    if (error) throw error;
  }

  async cambiarCanal(
    id: number,
    companyId: number,
    cambios: Partial<Pick<Canal, 'activo' | 'llave_cifrada' | 'ultimo_error'>>,
  ): Promise<boolean> {
    const { data, error } = await this.supabase.client
      .from('canales_de_conversacion')
      .update({ ...cambios, updated_at: new Date().toISOString() })
      .eq('id', id)
      .eq('company_id', companyId)
      .select('id');
    if (error) throw error;
    return (data ?? []).length > 0;
  }

  // ---- Conversaciones ----

  async lista(companyId: number, cerradas: boolean): Promise<Conversacion[]> {
    const base = this.supabase.client
      .from('conversaciones')
      .select(DE_LA_CONVERSACION)
      .eq('company_id', companyId);
    const { data, error } = await (
      cerradas ? base.eq('estado', 'cerrada') : base.neq('estado', 'cerrada')
    )
      .order('ultimo_mensaje_en', { ascending: false, nullsFirst: false })
      .limit(TOPE_DE_CHATS);
    if (error) throw error;
    return (data ?? []) as unknown as Conversacion[];
  }

  async una(id: number, companyId: number): Promise<Conversacion | null> {
    const { data, error } = await this.supabase.client
      .from('conversaciones')
      .select(DE_LA_CONVERSACION)
      .eq('id', id)
      .eq('company_id', companyId)
      .maybeSingle();
    if (error) throw error;
    return data as unknown as Conversacion | null;
  }

  async cambiar(
    id: number,
    companyId: number,
    cambios: Partial<Omit<Conversacion, 'id' | 'canal_id'>>,
  ): Promise<void> {
    const { error } = await this.supabase.client
      .from('conversaciones')
      .update(cambios)
      .eq('id', id)
      .eq('company_id', companyId);
    if (error) throw error;
  }

  // ---- Mensajes ----

  /** Los últimos, del más antiguo al más nuevo. */
  async mensajes(id: number, companyId: number): Promise<Mensaje[]> {
    const { data, error } = await this.supabase.client
      .from('mensajes_de_conversacion')
      .select(DEL_MENSAJE)
      .eq('conversacion_id', id)
      .eq('company_id', companyId)
      .order('enviado_en', { ascending: false })
      .order('id', { ascending: false })
      .limit(TOPE_DE_MENSAJES);
    if (error) throw error;
    return ((data ?? []) as unknown as Mensaje[]).reverse();
  }

  /** Guarda lo que llegó y pone al día su conversación, en un solo paso de
   *  la base: un mensaje repetido no cuenta dos veces. */
  async recibir(
    canal: Canal,
    m: MensajeQueLlega,
  ): Promise<{ conversacion_id: number; nuevo: boolean; sin_nombre: boolean }> {
    const { data, error } = await this.supabase.client.rpc(
      'recibir_mensaje_de_conversacion',
      {
        p_canal_id: canal.id,
        p_contacto: m.contacto,
        p_id_externo: m.id,
        p_sentido: m.sentido,
        p_autor: m.sentido === 'entra' ? 'cliente' : 'afuera',
        p_texto: m.texto,
        p_adjuntos: m.adjuntos,
        p_resumen: resumenDe(m.texto, m.adjuntos),
        p_enviado_en: m.enviadoEn,
      },
    );
    if (error) throw error;
    return data as {
      conversacion_id: number;
      nuevo: boolean;
      sin_nombre: boolean;
    };
  }

  /** El cliente lo borró: aquí también se borra lo que decía. */
  async borrar(canal: Canal, m: MensajeQueLlega): Promise<void> {
    const { data, error } = await this.supabase.client
      .from('conversaciones')
      .select('id, ultimo_mensaje_en')
      .eq('canal_id', canal.id)
      .eq('contacto_id_externo', m.contacto)
      .maybeSingle();
    if (error) throw error;
    if (!data) return;
    const conversacion = data as { id: number; ultimo_mensaje_en: string };
    const { data: borrados, error: e2 } = await this.supabase.client
      .from('mensajes_de_conversacion')
      .update({ estado: 'borrado', texto: null, adjuntos: [] })
      .eq('conversacion_id', conversacion.id)
      .eq('id_externo', m.id)
      .select('enviado_en');
    if (e2) throw e2;
    // Si era el último, tampoco queda en la línea de la bandeja.
    if (borrados?.[0]?.enviado_en === conversacion.ultimo_mensaje_en)
      await this.cambiar(conversacion.id, canal.company_id, {
        ultimo_mensaje: 'Mensaje borrado',
      });
  }

  async anotarSalida(
    companyId: number,
    conversacionId: number,
    texto: string,
    autor: { id: string; nombre: string },
  ): Promise<number> {
    const { data, error } = await this.supabase.client
      .from('mensajes_de_conversacion')
      .insert({
        company_id: companyId,
        conversacion_id: conversacionId,
        sentido: 'sale',
        autor: 'persona',
        autor_id: autor.id,
        autor_nombre: autor.nombre,
        texto,
        estado: 'enviando',
      })
      .select('id')
      .single();
    if (error) throw error;
    return (data as { id: number }).id;
  }

  async marcarFallo(id: number, motivo: string): Promise<void> {
    const { error } = await this.supabase.client
      .from('mensajes_de_conversacion')
      .update({ estado: 'fallo', error: motivo })
      .eq('id', id);
    if (error) throw error;
  }

  /** Salió. Si el eco de Meta llegó antes que su respuesta, ya hay una fila
   *  con ese id: se queda la nuestra, que dice quién lo escribió. */
  async marcarEnviado(
    id: number,
    conversacionId: number,
    idExterno: string,
  ): Promise<void> {
    const marcar = () =>
      this.supabase.client
        .from('mensajes_de_conversacion')
        .update({ estado: 'enviado', id_externo: idExterno })
        .eq('id', id);
    const { error } = await marcar();
    if (!error) return;
    if (error.code !== '23505') throw error;
    const { error: alBorrar } = await this.supabase.client
      .from('mensajes_de_conversacion')
      .delete()
      .eq('conversacion_id', conversacionId)
      .eq('id_externo', idExterno)
      .eq('autor', 'afuera');
    if (alBorrar) throw alBorrar;
    const { error: otra } = await marcar();
    if (otra) throw otra;
  }
}
