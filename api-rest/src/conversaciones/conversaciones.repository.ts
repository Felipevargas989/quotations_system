import { Injectable } from '@nestjs/common';
import { BUCKET_PRIVADO } from 'src/storage/storage.service';
import { SupabaseService } from 'src/supabase/supabase.service';
import { enOrden } from './en-orden';
import {
  resumenDe,
  type Adjunto,
  type MensajeQueLlega,
  type TipoDeCanal,
} from './meta/entrada';
import type { Recibo } from './meta/recibos';
import type {
  Canal,
  Cierre,
  ClienteReconocido,
  Conversacion,
  CotizacionDelCliente,
  Filtro,
  Mensaje,
  Nota,
  RespuestaGuardada,
} from './tipos';

export * from './tipos';

const DE_LA_CONVERSACION =
  'id, canal_id, contacto_id_externo, contacto_nombre, asunto, contacto_correo, copia, carpeta, estado, sin_leer, ultimo_mensaje, ultimo_mensaje_en, ultimo_sentido, ultimo_del_cliente_en, pospuesta_hasta, asignada_a, asignada_nombre, vuelve_a, espera_equipo_en, client_id, escribe_id, escribe_nombre, escribe_en, recordado_en, despedida_en, created_at';
/** La vista que además trae las etiquetas (migración 272). */
const BANDEJA = 'bandeja_de_conversaciones';
const CON_ETIQUETAS = `${DE_LA_CONVERSACION}, etiquetas`;
const DEL_MENSAJE =
  'id, sentido, autor, autor_nombre, texto, adjuntos, estado, error, enviado_en, entregado_en, leido_en';
const TOPE_DE_CHATS = 200;
const TOPE_DE_MENSAJES = 200;
/** En la ficha del chat van las últimas; el resto, en Clientes. */
const TOPE_DE_COTIZACIONES = 40;
const TOPE_DE_OTROS_CHATS = 10;
/** Abierta y sin postergar, o con la postergación ya cumplida. */
const enLaBandeja = () =>
  `pospuesta_hasta.is.null,pospuesta_hasta.lte.${new Date().toISOString()}`;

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
    canal: Pick<
      Canal,
      | 'company_id'
      | 'tipo'
      | 'nombre'
      | 'id_externo'
      | 'pagina_id'
      | 'llave_cifrada'
    > & {
      conectado_por_nombre: string | null;
      /** Solo en uno nuevo: al reconectar se respeta lo elegido. */
      solo_para?: string[];
      personal?: boolean;
      ultimo_error?: string;
    },
  ): Promise<void> {
    const { error } = await this.supabase.client
      .from('canales_de_conversacion')
      .upsert(
        {
          ultimo_error: null,
          ...canal,
          activo: true,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'tipo,id_externo' },
      );
    if (error) throw error;
  }

  async cambiarCanal(
    id: number,
    companyId: number,
    cambios: Partial<
      Omit<Canal, 'id' | 'company_id' | 'tipo' | 'id_externo' | 'solo_para'>
    >,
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

  async lista(
    companyId: number,
    canales: number[],
    o: Filtro,
  ): Promise<Conversacion[]> {
    if (!canales.length) return [];
    let q = this.supabase.client
      .from(BANDEJA)
      .select(CON_ETIQUETAS)
      .eq('company_id', companyId)
      .in('canal_id', canales);
    if (o.vista === 'cerradas') q = q.eq('estado', 'cerrada');
    if (o.vista === 'abiertas')
      q = q.neq('estado', 'cerrada').or(enLaBandeja());
    if (o.vista === 'pospuestas')
      q = q
        .neq('estado', 'cerrada')
        .gt('pospuesta_hasta', new Date().toISOString());
    if (o.sinResponder) q = q.eq('ultimo_sentido', 'entra');
    if (o.etiqueta) q = q.contains('etiquetas', [o.etiqueta]);
    for (const asi of o.asi) q = q.or(asi);
    if (o.de === 'sin_asignar') q = q.is('asignada_a', null);
    else if (o.de !== 'todos')
      q = q.eq('asignada_a', o.de === 'mias' ? o.persona : o.de);
    // Los recordatorios cumplidos van arriba, y lo pospuesto, por su hora.
    if (o.vista === 'abiertas' || o.vista === 'pospuestas')
      q = q.order('pospuesta_hasta', { ascending: true, nullsFirst: false });
    const { data, error } = await q
      .order('ultimo_mensaje_en', {
        ascending: o.orden === 'antiguas',
        nullsFirst: false,
      })
      .limit(TOPE_DE_CHATS);
    if (error) throw error;
    return (data ?? []) as unknown as Conversacion[];
  }

  /** Cuántas abiertas hay así; si no se dice, con el cliente al final. */
  async cuantas(
    companyId: number,
    canales: number[],
    asi = 'ultimo_sentido.eq.entra',
  ): Promise<number> {
    if (!canales.length) return 0;
    const { count, error } = await this.supabase.client
      .from('conversaciones')
      .select('id', { count: 'exact', head: true })
      .eq('company_id', companyId)
      .in('canal_id', canales)
      .neq('estado', 'cerrada')
      .or(asi)
      .or(enLaBandeja());
    if (error) throw error;
    return count ?? 0;
  }

  /** Un chat de ensayo: nace a cargo de BelIA (doc 28 §26). */
  async abrirEnsayo(
    canal: Canal,
    contacto: string,
    nombre: string,
  ): Promise<Conversacion> {
    const { data, error } = await this.supabase.client
      .from('conversaciones')
      .insert({
        company_id: canal.company_id,
        canal_id: canal.id,
        contacto_id_externo: contacto,
        contacto_nombre: nombre,
        estado: 'belia',
      })
      .select(DE_LA_CONVERSACION)
      .single();
    if (error) throw error;
    return data as unknown as Conversacion;
  }

  async una(id: number, companyId: number): Promise<Conversacion | null> {
    const { data, error } = await this.supabase.client
      .from(BANDEJA)
      .select(CON_ETIQUETAS)
      .eq('id', id)
      .eq('company_id', companyId)
      .maybeSingle();
    if (error) throw error;
    return data as unknown as Conversacion | null;
  }

  /** El chat con ese teléfono en ese canal; si no hay, lo abre. */
  async abrirChat(
    canal: Pick<Canal, 'id' | 'company_id'>,
    contacto: string,
    nombre: string,
  ): Promise<number> {
    const tabla = () => this.supabase.client.from('conversaciones');
    const buscar = async () => {
      const { data, error } = await tabla()
        .select('id')
        .eq('company_id', canal.company_id)
        .eq('canal_id', canal.id)
        .eq('contacto_id_externo', contacto)
        .maybeSingle();
      if (error) throw error;
      return (data as { id: number } | null)?.id;
    };
    const ya = await buscar();
    if (ya) return ya;
    const { data, error } = await tabla()
      .insert({
        company_id: canal.company_id,
        canal_id: canal.id,
        contacto_id_externo: contacto,
        contacto_nombre: nombre,
        estado: 'persona',
      })
      .select('id')
      .single();
    if (!error) return (data as { id: number }).id;
    // 23505: escribió, o lo abrió otra persona, en ese mismo instante.
    const otro = error.code === '23505' ? await buscar() : undefined;
    if (!otro) throw error;
    return otro;
  }

  async cambiar(
    id: number,
    companyId: number,
    cambios: Partial<Omit<Conversacion, 'id' | 'canal_id' | 'etiquetas'>>,
  ): Promise<void> {
    const { error } = await this.supabase.client
      .from('conversaciones')
      .update(cambios)
      .eq('id', id)
      .eq('company_id', companyId);
    if (error) throw error;
  }

  /** Queda a cargo solo si no había nadie, o si estaba `enLugarDe`. */
  async tomarSiEstaLibre(
    id: number,
    companyId: number,
    quien: { id: string; nombre: string },
    enLugarDe?: string | null,
  ): Promise<void> {
    const { error } = await this.supabase.client
      .from('conversaciones')
      .update({ asignada_a: quien.id, asignada_nombre: quien.nombre })
      .eq('id', id)
      .eq('company_id', companyId)
      .or(`asignada_a.is.null,asignada_a.eq.${enLugarDe ?? quien.id}`);
    if (error) throw error;
  }

  // ---- El cliente del chat (doc 28 §16) ----

  async cliente(
    id: string,
    companyId: number,
  ): Promise<ClienteReconocido | null> {
    const { data, error } = await this.supabase.client
      .from('clients')
      .select('id, name, client_type, email, phone')
      .eq('id', id)
      .eq('company_id', companyId)
      .maybeSingle();
    if (error) throw error;
    return data as ClienteReconocido | null;
  }

  async cotizaciones(
    clienteId: string,
    companyId: number,
  ): Promise<CotizacionDelCliente[]> {
    const { data, error } = await this.supabase.client
      .from('quotations')
      .select(
        'id, quotation_number, quotation_status, event_type, event_date, people_count, total_amount',
      )
      .eq('client_id', clienteId)
      .eq('company_id', companyId)
      .order('event_date', { ascending: false, nullsFirst: false })
      .limit(TOPE_DE_COTIZACIONES);
    if (error) throw error;
    return (data ?? []) as CotizacionDelCliente[];
  }

  /** Los demás chats del mismo cliente, en los canales que se ven. */
  async otrosChats(
    companyId: number,
    clienteId: string,
    menos: number,
    canales: number[],
  ): Promise<Conversacion[]> {
    const { data, error } = await this.supabase.client
      .from('conversaciones')
      .select(DE_LA_CONVERSACION)
      .eq('company_id', companyId)
      .eq('client_id', clienteId)
      .neq('id', menos)
      .in('canal_id', canales)
      .order('ultimo_mensaje_en', { ascending: false, nullsFirst: false })
      .limit(TOPE_DE_OTROS_CHATS);
    if (error) throw error;
    return (data ?? []) as unknown as Conversacion[];
  }

  // ---- Los cierres y su motivo ----

  async anotarCierre(
    id: number,
    companyId: number,
    motivo: string,
    autor: { id: string | null; nombre: string },
  ): Promise<void> {
    const { error } = await this.supabase.client
      .from('cierres_de_conversacion')
      .insert({
        company_id: companyId,
        conversacion_id: id,
        motivo,
        autor_id: autor.id,
        autor_nombre: autor.nombre,
      });
    if (error) throw error;
  }

  async ultimoCierre(id: number, companyId: number): Promise<Cierre | null> {
    const { data, error } = await this.supabase.client
      .from('cierres_de_conversacion')
      .select('motivo, autor_nombre, created_at')
      .eq('conversacion_id', id)
      .eq('company_id', companyId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    return data as Cierre | null;
  }

  // ---- Notas internas ----

  async notas(id: number, companyId: number): Promise<Nota[]> {
    const { data, error } = await this.supabase.client
      .from('notas_de_conversacion')
      .select('id, texto, autor_nombre, created_at')
      .eq('conversacion_id', id)
      .eq('company_id', companyId)
      .order('created_at', { ascending: false })
      .limit(TOPE_DE_MENSAJES);
    if (error) throw error;
    return ((data ?? []) as Nota[]).reverse();
  }

  async anotar(
    id: number,
    companyId: number,
    texto: string,
    autor: { id: string | null; nombre: string },
  ): Promise<void> {
    const { error } = await this.supabase.client
      .from('notas_de_conversacion')
      .insert({
        company_id: companyId,
        conversacion_id: id,
        texto,
        autor_id: autor.id,
        autor_nombre: autor.nombre,
      });
    if (error) throw error;
  }

  // ---- Respuestas guardadas ----

  async respuestas(companyId: number): Promise<RespuestaGuardada[]> {
    const { data, error } = await this.supabase.client
      .from('respuestas_guardadas')
      .select('id, atajo, texto, pdf, belia, cuando')
      .eq('company_id', companyId)
      .order('atajo');
    if (error) throw error;
    return (data ?? []) as RespuestaGuardada[];
  }

  /** Crea o cambia una. Falso si ya hay otra con ese atajo, nulo si no
   *  existe. */
  async guardarRespuesta(
    companyId: number,
    {
      id,
      quien,
      ...r
    }: Omit<RespuestaGuardada, 'id'> & {
      id?: number;
      quien: string;
    },
  ): Promise<boolean | null> {
    const tabla = this.supabase.client.from('respuestas_guardadas');
    const { data, error } = await (
      id === undefined
        ? tabla.insert({
            ...r,
            company_id: companyId,
            creada_por_nombre: quien,
          })
        : tabla
            .update({ ...r, updated_at: new Date().toISOString() })
            .eq('id', id)
            .eq('company_id', companyId)
    ).select('id');
    if (error?.code === '23505') return false;
    if (error) throw error;
    return (data ?? []).length > 0 ? true : null;
  }

  async borrarRespuesta(id: number, companyId: number): Promise<void> {
    const { error } = await this.supabase.client
      .from('respuestas_guardadas')
      .delete()
      .eq('id', id)
      .eq('company_id', companyId);
    if (error) throw error;
  }

  /** El PDF de una respuesta. La ruta ya se revisó al guardarla. */
  async bajarPdf(ruta: string): Promise<Buffer> {
    const { data, error } = await this.supabase.client.storage
      .from(BUCKET_PRIVADO)
      .download(ruta);
    if (error) throw error;
    return Buffer.from(await data.arrayBuffer());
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
    return enOrden((data ?? []) as unknown as Mensaje[]);
  }

  /** Guarda lo que llegó y pone al día su conversación, en un solo paso de
   *  la base: un mensaje repetido no cuenta dos veces. */
  async recibir(
    canal: Canal,
    m: Omit<
      MensajeQueLlega,
      'canal' | 'cuenta' | 'app' | 'borrado' | 'editado' | 'nombre'
    >,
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

  /** Las copias del depósito. Falso si el mensaje ya no está. */
  async guardarAdjuntos(
    id: number,
    companyId: number,
    adjuntos: Adjunto[],
  ): Promise<boolean> {
    const { data, error } = await this.supabase.client
      .from('mensajes_de_conversacion')
      .update({ adjuntos })
      .eq('id', id)
      .eq('company_id', companyId)
      .neq('estado', 'borrado')
      .select('id');
    if (error) throw error;
    return (data ?? []).length > 0;
  }

  /** Cambia el texto de un mensaje que se corrigió desde afuera. Dice si
   *  estaba. */
  async corregir(canal: Canal, m: MensajeQueLlega): Promise<boolean> {
    const { data, error } = await this.supabase.client
      .from('mensajes_de_conversacion')
      .update({ texto: m.texto })
      .eq('company_id', canal.company_id)
      .eq('id_externo', m.id)
      .eq('sentido', 'sale')
      .neq('estado', 'borrado')
      .select('conversacion_id, enviado_en, adjuntos');
    if (error) throw error;
    const [uno] = (data ?? []) as {
      conversacion_id: number;
      enviado_en: string;
      adjuntos: Adjunto[];
    }[];
    if (!uno) return false;
    const { error: e2 } = await this.supabase.client
      .from('conversaciones')
      .update({ ultimo_mensaje: resumenDe(m.texto, uno.adjuntos) })
      .eq('id', uno.conversacion_id)
      .eq('company_id', canal.company_id)
      .eq('ultimo_mensaje_en', uno.enviado_en);
    if (e2) throw e2;
    return true;
  }

  /** El cliente lo borró: aquí también se borra lo que decía. Devuelve las
   *  copias de sus archivos, para sacarlas del depósito. */
  async borrar(canal: Canal, m: MensajeQueLlega): Promise<string[]> {
    const { data, error } = await this.supabase.client
      .from('conversaciones')
      .select('id, ultimo_mensaje_en')
      .eq('canal_id', canal.id)
      .eq('contacto_id_externo', m.contacto)
      .maybeSingle();
    if (error) throw error;
    if (!data) return [];
    const conversacion = data as { id: number; ultimo_mensaje_en: string };
    const { data: antes, error: e0 } = await this.supabase.client
      .from('mensajes_de_conversacion')
      .select('adjuntos')
      .eq('conversacion_id', conversacion.id)
      .eq('id_externo', m.id)
      .maybeSingle();
    if (e0) throw e0;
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
    return ((antes as { adjuntos: Adjunto[] } | null)?.adjuntos ?? []).flatMap(
      (a) => a.ruta ?? [],
    );
  }

  async anotarSalida(
    companyId: number,
    conversacionId: number,
    texto: string,
    autor: { id: string | null; nombre: string },
    de: 'persona' | 'belia' = 'persona',
  ): Promise<number> {
    const { data, error } = await this.supabase.client
      .from('mensajes_de_conversacion')
      .insert({
        company_id: companyId,
        conversacion_id: conversacionId,
        sentido: 'sale',
        autor: de,
        autor_id: autor.id,
        autor_nombre: autor.nombre,
        texto: texto || null,
        estado: 'enviando',
      })
      .select('id')
      .single();
    if (error) throw error;
    return (data as { id: number }).id;
  }

  /** Lo que salió de este chat, por aquí o por fuera. */
  async loQueSalio(
    id: number,
    companyId: number,
  ): Promise<{ id_externo: string | null; texto: string | null }[]> {
    const { data, error } = await this.supabase.client
      .from('mensajes_de_conversacion')
      .select('id_externo, texto')
      .eq('conversacion_id', id)
      .eq('company_id', companyId)
      .eq('sentido', 'sale')
      .order('id', { ascending: false })
      .limit(TOPE_DE_MENSAJES);
    if (error) throw error;
    return data ?? [];
  }

  /** El chat de un contacto, con lo que se dijo desde esa hora. */
  async recientesDe(
    canal: Canal,
    contacto: string,
    desde: string,
  ): Promise<{ id: number; mensajes: Mensaje[] } | null> {
    const { data: chat, error } = await this.supabase.client
      .from('conversaciones')
      .select('id')
      .eq('company_id', canal.company_id)
      .eq('canal_id', canal.id)
      .eq('contacto_id_externo', contacto)
      .maybeSingle();
    if (error) throw error;
    if (!chat) return null;
    const id = (chat as { id: number }).id;
    const todos = await this.mensajes(id, canal.company_id);
    const corte = Date.parse(desde);
    return {
      id,
      mensajes: todos.filter((m) => Date.parse(m.enviado_en) >= corte),
    };
  }

  /** Una que contestó Meta sola (doc 28 §40). El chat no pasa a ser de una
   *  persona y sigue sin leer; si es lo último, queda respondido. */
  async anotarAutomatica(
    companyId: number,
    conversacionId: number,
    m: {
      id_externo: string;
      texto: string | null;
      adjuntos?: Adjunto[];
      autor_nombre: string;
      enviado_en: string;
      resumen: string;
    },
  ): Promise<void> {
    const { resumen, ...mensaje } = m;
    const { error } = await this.supabase.client
      .from('mensajes_de_conversacion')
      .insert({
        ...mensaje,
        company_id: companyId,
        conversacion_id: conversacionId,
        sentido: 'sale',
        autor: 'afuera',
        estado: 'enviado',
      });
    // 23505: otra lectura la guardó recién.
    if (error?.code === '23505') return;
    if (error) throw error;
    const { error: alPonerAlDia } = await this.supabase.client
      .from('conversaciones')
      .update({
        ultimo_mensaje: resumen,
        ultimo_mensaje_en: m.enviado_en,
        ultimo_sentido: 'sale',
      })
      .eq('id', conversacionId)
      .eq('company_id', companyId)
      .lt('ultimo_mensaje_en', m.enviado_en);
    if (alPonerAlDia) throw alPonerAlDia;
  }

  async marcarFallo(id: number, motivo: string): Promise<void> {
    const { error } = await this.supabase.client
      .from('mensajes_de_conversacion')
      .update({ estado: 'fallo', error: motivo })
      .eq('id', id);
    if (error) throw error;
  }

  /** WhatsApp avisó después que uno nuestro no llegó. Si era lo último del
   *  chat, vuelve a quedar sin responder. */
  async noLlego(
    canal: Canal,
    idExterno: string,
    motivo: string,
  ): Promise<void> {
    const { data, error } = await this.supabase.client
      .from('mensajes_de_conversacion')
      .update({ estado: 'fallo', error: motivo })
      .eq('company_id', canal.company_id)
      .eq('id_externo', idExterno)
      .eq('sentido', 'sale')
      .select('conversacion_id, texto');
    if (error) throw error;
    for (const m of (data ?? []) as {
      conversacion_id: number;
      texto: string | null;
    }[]) {
      const { error: e2 } = await this.supabase.client
        .from('conversaciones')
        .update({ ultimo_sentido: 'entra' })
        .eq('id', m.conversacion_id)
        .eq('company_id', canal.company_id)
        .eq('canal_id', canal.id)
        .eq('ultimo_sentido', 'sale')
        .eq('ultimo_mensaje', resumenDe(m.texto, []));
      if (e2) throw e2;
    }
  }

  /** Entregado o leído (doc 28 §68). Dice si el mensaje estaba. */
  async anotarRecibo(canal: Canal, r: Recibo): Promise<boolean> {
    const de = () =>
      this.supabase.client
        .from('mensajes_de_conversacion')
        .select('id, conversacion_id, enviado_en')
        .eq('company_id', canal.company_id)
        .eq('sentido', 'sale');
    const uno = r.id ?? ('id' in r.hasta ? r.hasta.id : null);
    let hasta = r.contacto && 'fecha' in r.hasta ? r.hasta.fecha : null;
    let chat: number | undefined;
    if (uno) {
      const { data, error } = await de().eq('id_externo', uno).limit(1);
      if (error) throw error;
      const [m] = data ?? [];
      if (!m) return false;
      chat = m.conversacion_id as number;
      hasta = m.enviado_en as string;
    } else {
      const { data, error } = await this.supabase.client
        .from('conversaciones')
        .select('id')
        .eq('canal_id', canal.id)
        .eq('contacto_id_externo', r.contacto)
        .limit(1);
      if (error) throw error;
      chat = (data ?? [])[0]?.id as number | undefined;
      if (!chat) return false;
    }
    // Leído es también entregado. Lo ya anotado no se mueve.
    for (const campo of r.leido
      ? ['entregado_en', 'leido_en']
      : ['entregado_en']) {
      const cambio = this.supabase.client
        .from('mensajes_de_conversacion')
        .update({ [campo]: r.cuando })
        .eq('company_id', canal.company_id)
        .eq('conversacion_id', chat)
        .eq('sentido', 'sale')
        .eq('estado', 'enviado')
        .is(campo, null);
      const { error } = await (r.id
        ? cambio.eq('id_externo', r.id)
        : cambio.lte('enviado_en', hasta));
      if (error) throw error;
    }
    return true;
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
