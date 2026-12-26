import { Injectable } from '@nestjs/common';
import { SupabaseService } from 'src/supabase/supabase.service';
import type { Canal } from '../conversaciones.repository';
import type { EventoDelDia, NotaConFecha, Viva } from './textos';

export interface ConfigDeAvisos {
  company_id: number;
  canal_id: number;
  telefono: string;
  hora: number;
  activo: boolean;
  dia: boolean;
  pendientes: boolean;
  chats: boolean;
  restaurante: boolean;
  contingencias: boolean;
  hora_restaurante: number;
  escribio_en: string | null;
}

/** Otro teléfono que también los recibe, con sus propias 24 horas (§81). */
export interface OtroTelefono {
  id: number;
  nombre: string;
  telefono: string;
  escribio_en: string | null;
}

/** A quién le sale: el de la configuración, u otro. */
export type Destino = ConfigDeAvisos & { otro?: OtroTelefono };

/** Lo que distingue en `avisos_enviados` lo mandado a otro teléfono. */
export const marcaDe = (otro?: Pick<OtroTelefono, 'id'>) =>
  otro ? `#${String(otro.id)}` : '';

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
    c: Partial<Omit<ConfigDeAvisos, 'company_id' | 'escribio_en'>> & {
      escribio_en?: null;
    },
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

  async escribio(
    companyId: number,
    cuando: string,
    otro?: number,
  ): Promise<void> {
    const q = this.db
      .from(otro ? 'telefonos_de_avisos' : 'avisos_al_equipo')
      .update({ escribio_en: cuando })
      .eq('company_id', companyId);
    const { error } = await (otro ? q.eq('id', otro) : q);
    if (error) throw error;
  }

  async otros(companyId: number): Promise<OtroTelefono[]> {
    const { data, error } = await this.db
      .from('telefonos_de_avisos')
      .select('id, nombre, telefono, escribio_en')
      .eq('company_id', companyId)
      .order('id');
    if (error) throw error;
    return (data ?? []) as OtroTelefono[];
  }

  async agregarOtro(
    companyId: number,
    o: Pick<OtroTelefono, 'nombre' | 'telefono'>,
  ): Promise<void> {
    const { error } = await this.db
      .from('telefonos_de_avisos')
      .insert({ ...o, company_id: companyId });
    if (error) throw error;
  }

  async quitarOtro(companyId: number, id: number): Promise<void> {
    const { error } = await this.db
      .from('telefonos_de_avisos')
      .delete()
      .eq('company_id', companyId)
      .eq('id', id);
    if (error) throw error;
  }

  /** Se eligió otro WhatsApp para mandarlos: nadie le ha escrito a ese. */
  async cerrarOtros(companyId: number): Promise<void> {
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
    otro?: OtroTelefono,
  ): Promise<{ error: string | null; created_at: string } | null> {
    const q = this.db
      .from('avisos_enviados')
      .select('error, created_at')
      .eq('company_id', companyId)
      .not('clave', 'like', 'toque:%');
    const { data, error } = await (
      otro
        ? q.like('clave', `%${marcaDe(otro)}`)
        : q.not('clave', 'like', '%#%')
    )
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
    const { data: notas, error: e2 } = await this.db
      .from('notas_de_conversacion')
      .select('conversacion_id, texto, created_at')
      .eq('company_id', companyId)
      .is('autor_id', null)
      .in(
        'conversacion_id',
        filas.map((f) => f.id),
      )
      .order('id', { ascending: false })
      .limit(200);
    if (e2) throw e2;
    return filas.map((f) => {
      // La nota va justo antes de pasarlo: una más vieja es de otra vez.
      const nota = (
        (notas ?? []) as {
          conversacion_id: number;
          texto: string;
          created_at: string;
        }[]
      ).find(
        (n) =>
          n.conversacion_id === f.id &&
          Date.parse(n.created_at) > Date.parse(f.espera_equipo_en) - 120_000,
      );
      return {
        id: f.id,
        nombre: f.contacto_nombre?.trim() || 'Sin nombre',
        canal: f.canales_de_conversacion.tipo,
        desde: f.espera_equipo_en,
        que: nota?.texto ?? f.ultimo_mensaje ?? 'ver el chat',
      };
    });
  }

  /** Los aceptados de hoy en adelante, y los que siguen en curso. */
  async eventos(companyId: number, hoy: string): Promise<EventoDelDia[]> {
    const { data, error } = await this.db
      .from('quotations')
      .select(
        'quotation_number, event_date, event_end_date, people_count, children_count, observations, items, clients(name)',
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
