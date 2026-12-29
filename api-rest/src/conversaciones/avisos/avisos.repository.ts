import { Injectable } from '@nestjs/common';
import { SupabaseService } from 'src/supabase/supabase.service';
import type { Canal } from '../conversaciones.repository';
import type { EventoDelDia, NotaConFecha, Viva } from './textos';

export interface ConfigDeAvisos {
  company_id: number;
  canal_id: number;
  hora: number;
  activo: boolean;
  dia: boolean;
  pendientes: boolean;
  chats: boolean;
  restaurante: boolean;
  contingencias: boolean;
  hora_restaurante: number;
}

/** Quien los recibe, con sus propias 24 horas (§81). */
export interface TelefonoDeAvisos {
  id: number;
  nombre: string;
  telefono: string;
  escribio_en: string | null;
}

export type Destino = ConfigDeAvisos & TelefonoDeAvisos;

/** Con lo que termina en `avisos_enviados` lo mandado a cada teléfono. */
export const marcaDe = (t: Pick<TelefonoDeAvisos, 'id'>) => `#${String(t.id)}`;

export interface ChatQueEspera {
  id: number;
  nombre: string;
  canal: string;
  desde: string;
  que: string;
}

const TOPE = 1000;

@Injectable()
export class AvisosRepository {
  constructor(private readonly supabase: SupabaseService) {}

  private get db() {
    return this.supabase.client;
  }

  async de(companyId: number): Promise<ConfigDeAvisos | null> {
    const { data, error } = await this.db
      .from('avisos_al_equipo')
      .select('*')
      .eq('company_id', companyId)
      .maybeSingle();
    if (error) throw error;
    return data as ConfigDeAvisos | null;
  }

  /** Las encendidas de todas las empresas: las recorre el reloj. */
  async encendidas(): Promise<ConfigDeAvisos[]> {
    const { data, error } = await this.db
      .from('avisos_al_equipo')
      .select('*')
      .eq('activo', true);
    if (error) throw error;
    return (data ?? []) as ConfigDeAvisos[];
  }

  async guardar(
    companyId: number,
    c: Omit<Partial<ConfigDeAvisos>, 'company_id'>,
  ): Promise<void> {
    const { error } = await this.db.from('avisos_al_equipo').upsert(
      {
        ...c,
        company_id: companyId,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'company_id' },
    );
    if (error) throw error;
  }

  async escribio(companyId: number, id: number, cuando: string): Promise<void> {
    const { error } = await this.db
      .from('telefonos_de_avisos')
      .update({ escribio_en: cuando })
      .eq('company_id', companyId)
      .eq('id', id);
    if (error) throw error;
  }

  async telefonos(companyId: number): Promise<TelefonoDeAvisos[]> {
    const { data, error } = await this.db
      .from('telefonos_de_avisos')
      .select('id, nombre, telefono, escribio_en')
      .eq('company_id', companyId)
      .order('created_at')
      .order('id');
    if (error) throw error;
    return (data ?? []) as TelefonoDeAvisos[];
  }

  async agregar(
    companyId: number,
    o: Pick<TelefonoDeAvisos, 'nombre' | 'telefono'>,
  ): Promise<void> {
    const { error } = await this.db
      .from('telefonos_de_avisos')
      .insert({ ...o, company_id: companyId });
    if (error) throw error;
  }

  async quitar(companyId: number, id: number): Promise<void> {
    const { error } = await this.db
      .from('telefonos_de_avisos')
      .delete()
      .eq('company_id', companyId)
      .eq('id', id);
    if (error) throw error;
  }

  /** Se eligió otro WhatsApp para mandarlos: nadie le ha escrito a ese. */
  async cerrarVentanas(companyId: number): Promise<void> {
    const { error } = await this.db
      .from('telefonos_de_avisos')
      .update({ escribio_en: null })
      .eq('company_id', companyId);
    if (error) throw error;
  }

  /** Aparta un aviso. Falso si ya se había mandado (o lo tomó otro motor). */
  async apartar(companyId: number, clave: string): Promise<boolean> {
    const { data, error } = await this.db
      .from('avisos_enviados')
      .upsert(
        { company_id: companyId, clave },
        { onConflict: 'company_id,clave', ignoreDuplicates: true },
      )
      .select('id');
    if (error) throw error;
    return (data ?? []).length > 0;
  }

  async anotar(
    companyId: number,
    clave: string,
    r: { id_externo?: string; error?: string },
  ): Promise<void> {
    const { error } = await this.db
      .from('avisos_enviados')
      .update(r)
      .eq('company_id', companyId)
      .eq('clave', clave);
    if (error) throw error;
  }

  /** Meta avisa después que uno no llegó. */
  async noLlego(
    companyId: number,
    idExterno: string,
    motivo: string,
  ): Promise<void> {
    const { error } = await this.db
      .from('avisos_enviados')
      .update({ error: motivo })
      .eq('company_id', companyId)
      .eq('id_externo', idExterno);
    if (error) throw error;
  }

  async ultimo(
    companyId: number,
    t: Pick<TelefonoDeAvisos, 'id'>,
  ): Promise<{ error: string | null; created_at: string } | null> {
    const { data, error } = await this.db
      .from('avisos_enviados')
      .select('error, created_at')
      .eq('company_id', companyId)
      .not('clave', 'like', 'toque:%')
      .like('clave', `%${marcaDe(t)}`)
      .order('id', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    return data as { error: string | null; created_at: string } | null;
  }

  async canal(companyId: number, id: number): Promise<Canal | null> {
    const { data, error } = await this.db
      .from('canales_de_conversacion')
      .select('*')
      .eq('company_id', companyId)
      .eq('id', id)
      .eq('activo', true)
      .maybeSingle();
    if (error) throw error;
    return data as Canal | null;
  }

  /** Los que esperan a una persona, con lo que necesitan. */
  async chats(companyId: number, desde?: string): Promise<ChatQueEspera[]> {
    let q = this.db
      .from('conversaciones')
      .select(
        'id, contacto_nombre, espera_equipo_en, ultimo_mensaje, canales_de_conversacion!inner(tipo)',
      )
      .eq('company_id', companyId)
      .neq('estado', 'cerrada')
      .neq('canales_de_conversacion.tipo', 'prueba')
      .not('espera_equipo_en', 'is', null);
    if (desde) q = q.gte('espera_equipo_en', desde);
    const { data, error } = await q.order('espera_equipo_en').limit(50);
    if (error) throw error;
    const filas = (data ?? []) as unknown as {
      id: number;
      contacto_nombre: string | null;
      espera_equipo_en: string;
      ultimo_mensaje: string | null;
      canales_de_conversacion: { tipo: string };
    }[];
    if (!filas.length) return [];
    const porQue = await this.porQueEsperan(companyId, filas);
    return filas.map((f) => ({
      id: f.id,
      nombre: f.contacto_nombre?.trim() || 'Sin nombre',
      canal: f.canales_de_conversacion.tipo,
      desde: f.espera_equipo_en,
      que: porQue.get(f.id)?.at(-1) ?? f.ultimo_mensaje ?? 'ver el chat',
    }));
  }

  /** Lo que quedó anotado al pasar cada chat, de lo más viejo a lo último. */
  async porQueEsperan(
    companyId: number,
    chats: { id: number; espera_equipo_en: string }[],
  ): Promise<Map<number, string[]>> {
    const porQue = new Map<number, string[]>();
    if (!chats.length) return porQue;
    const { data, error } = await this.db
      .from('notas_de_conversacion')
      .select('conversacion_id, texto, created_at')
      .eq('company_id', companyId)
      .is('autor_id', null)
      .in(
        'conversacion_id',
        chats.map((c) => c.id),
      )
      .order('id', { ascending: false })
      .limit(200);
    if (error) throw error;
    const notas = (
      (data ?? []) as {
        conversacion_id: number;
        texto: string;
        created_at: string;
      }[]
    ).reverse();
    for (const c of chats) {
      // La nota va justo antes de pasarlo: una más vieja es de otra vez.
      const desde = Date.parse(c.espera_equipo_en) - 120_000;
      const suyas = notas
        .filter(
          (n) => n.conversacion_id === c.id && Date.parse(n.created_at) > desde,
        )
        .map((n) => n.texto);
      if (suyas.length) porQue.set(c.id, [...new Set(suyas)]);
    }
    return porQue;
  }

  /** Los aceptados de hoy en adelante, y los que siguen en curso. */
  async eventos(companyId: number, hoy: string): Promise<EventoDelDia[]> {
    const { data, error } = await this.db
      .from('quotations')
      .select(
        'quotation_number, event_date, event_end_date, people_count, children_count, observations, exclusividad, items, clients(name)',
      )
      .eq('company_id', companyId)
      .in('quotation_status', ['aceptada', 'realizada'])
      .or(`event_date.gte.${hoy},event_end_date.gte.${hoy}`)
      .order('event_date')
      .limit(30);
    if (error) throw error;
    return (data ?? []) as unknown as EventoDelDia[];
  }

  /** Las notas y las tareas de «Plan del día». */
  async notasDelDia(companyId: number, hoy: string): Promise<string[]> {
    const [notas, tareas] = await Promise.all([
      this.db
        .from('day_notes')
        .select('text')
        .eq('company_id', companyId)
        .eq('day', hoy)
        .eq('done', false)
        .order('id'),
      this.db
        .from('tareas_generales_del_dia')
        .select('texto')
        .eq('company_id', companyId)
        .eq('fecha', hoy),
    ]);
    if (notas.error) throw notas.error;
    if (tareas.error) throw tareas.error;
    return [
      ...(notas.data as { text: string }[]).map((n) => n.text),
      ...(tareas.data as { texto: string }[]).flatMap((t) =>
        t.texto.split('\n'),
      ),
    ]
      .map((t) => t.replace(/^[\s•■-]+/, '').trim())
      .filter(Boolean);
  }

  /** Sin enviar o esperando respuesta, con el evento por delante. */
  async vivas(companyId: number, hoy: string): Promise<Viva[]> {
    const { data, error } = await this.db
      .from('quotations')
      .select(
        'id, quotation_number, quotation_status, event_date, clients(name)',
      )
      .eq('company_id', companyId)
      .in('quotation_status', ['solicitada', 'enviada', 'en_negociacion'])
      .or(`event_date.gte.${hoy},event_date.is.null`)
      .order('event_date')
      .limit(TOPE);
    if (error) throw error;
    return (data ?? []) as unknown as Viva[];
  }

  /** De a tandas: la lista de ids viaja en la dirección. */
  async compromisos(companyId: number, ids: string[]): Promise<NotaConFecha[]> {
    const tandas: string[][] = [];
    for (let i = 0; i < ids.length; i += 50) tandas.push(ids.slice(i, i + 50));
    const partes = await Promise.all(
      tandas.map(async (tanda) => {
        const { data, error } = await this.db
          .from('quotation_followups')
          .select(
            'quotation_id, created_at, tipo, note, next_contact_date, next_contact_done_at',
          )
          .eq('company_id', companyId)
          .in('quotation_id', tanda)
          .not('next_contact_date', 'is', null)
          .order('id')
          .limit(TOPE);
        if (error) throw error;
        return (data ?? []) as unknown as NotaConFecha[];
      }),
    );
    return partes.flat();
  }

  async comprobantes(companyId: number): Promise<number> {
    const { count, error } = await this.db
      .from('portal_receipts')
      .select('id', { count: 'exact', head: true })
      .eq('company_id', companyId)
      .eq('status', 'pendiente');
    if (error) throw error;
    return count ?? 0;
  }

  async empresa(companyId: number): Promise<string> {
    const { data, error } = await this.db
      .from('companies')
      .select('name')
      .eq('id', companyId)
      .single();
    if (error) throw error;
    return (data as { name: string }).name;
  }
}
