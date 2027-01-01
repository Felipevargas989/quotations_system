import type { Adjunto, TipoDeCanal } from './meta/entrada';

// Lo que se guarda de un chat y lo que se pide de la bandeja.

/** `nueva`: nadie lo tomó, lo atiende quien diga su canal (migración 265). */
export type EstadoDeConversacion = 'nueva' | 'belia' | 'persona' | 'cerrada';

/** Qué hace BelIA en un canal. */
export type ModoDeBelia = 'apagada' | 'sugiere' | 'sola';

/** Qué parte de la bandeja se mira. */
export type Vista = 'abiertas' | 'pospuestas' | 'cerradas' | 'todas';
export type Orden = 'nuevas' | 'antiguas';
/** `todos`, `mias`, `belia`, `sin_asignar` o el id de una persona. */
export type ACargoDe = string;

export const ETIQUETAS = [
  'reservo_cabana',
  'por_pagar',
  'cotizacion_enviada',
  'evento_confirmado',
] as const;
export type Etiqueta = (typeof ETIQUETAS)[number];

/** Lo que se pide de la bandeja. `persona`: quién la mira. */
export interface Filtro {
  vista: Vista;
  orden: Orden;
  /** Lo que además tiene que cumplir (`para-el-equipo.ts`). */
  asi: string[];
  de: ACargoDe;
  etiqueta?: Etiqueta;
  persona: string;
}

/** Un texto del equipo que se inserta con «/» (migración 257). */
export interface RespuestaGuardada {
  id: number;
  atajo: string;
  texto: string;
  /** El archivo que sale con ella (migración 268). */
  pdf: { nombre: string; ruta: string } | null;
  /** Si BelIA la puede usar, y en qué caso. */
  belia: boolean;
  cuando: string | null;
}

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
  /** Privado: los user_id que lo ven (migración 258). */
  solo_para: string[] | null;
  /** El buzón de una persona: lo ve solo ella (migración 278). */
  personal?: boolean;
  /** Cómo atiende BelIA (migración 265). */
  belia: ModoDeBelia;
  cuando: 'siempre' | 'noche';
  /** Reserva y cobra sin que una persona lo apruebe. */
  reserva_sola: boolean;
  /** Manda sola la cotización de un evento (migración 266). */
  cotiza_sola: boolean;
  /** Recuerda una vez y cierra los que quedaron quietos (migración 272). */
  cierra_sola: boolean;
  /** Sale en «Nuevo chat»: tiene tarjeta en Meta para plantillas (§63). */
  escribe_primero: boolean;
  /** A cargo de quién quedan las empresas (migración 277, §75). */
  empresas_a: string | null;
  /** A quién le queda lo que Bela no puede resolver (migración 283, §83). */
  pasa_a: string | null;
}

export interface Conversacion {
  id: number;
  canal_id: number;
  contacto_id_externo: string;
  contacto_nombre: string | null;
  /** En el correo, cada hilo es un chat: su asunto y a quién se le contesta
   *  (migración 278). */
  asunto?: string | null;
  contacto_correo?: string | null;
  /** A quién más se le contesta, y dónde quedó su correo al cerrar el chat:
   *  `''` es que sigue en la bandeja, `null` que falta guardarlo. */
  copia?: string[] | null;
  carpeta?: string | null;
  estado: EstadoDeConversacion;
  sin_leer: number;
  ultimo_mensaje: string | null;
  ultimo_mensaje_en: string | null;
  ultimo_sentido: 'entra' | 'sale' | null;
  ultimo_del_cliente_en: string | null;
  /** Fuera de «Abiertas» hasta esa hora. Ya pasada, es un recordatorio. */
  pospuesta_hasta: string | null;
  /** Quién está a cargo (migración 259). */
  asignada_a: string | null;
  asignada_nombre: string | null;
  /** BelIA lo pasó y puede retomarlo: el estado que tenía (migración 267). */
  vuelve_a: 'nueva' | 'belia' | null;
  /** Desde cuándo espera a alguien del equipo (migración 269). */
  espera_equipo_en: string | null;
  /** El cliente de Eventia, confirmado por una persona (migración 260). */
  client_id: string | null;
  /** Quién está escribiendo una respuesta. Vale unos segundos. */
  escribe_id: string | null;
  escribe_nombre: string | null;
  escribe_en: string | null;
  /** Valen si son posteriores a `ultimo_del_cliente_en` (migración 272). */
  recordado_en: string | null;
  despedida_en: string | null;
  /** De la vista de la bandeja: salen de su reserva y sus cotizaciones. */
  etiquetas?: Etiqueta[];
  created_at: string;
}

export interface Cierre {
  motivo: string;
  autor_nombre: string | null;
  created_at: string;
}

export interface ClienteReconocido {
  id: string;
  name: string;
  client_type: string | null;
  email: string | null;
  phone: string | null;
}

export interface CotizacionDelCliente {
  id: string;
  quotation_number: number | null;
  quotation_status: string;
  event_type: string | null;
  event_date: string | null;
  people_count: number | null;
  total_amount: number | string | null;
}

/** Lo que el equipo se deja escrito. El cliente nunca la ve. */
export interface Nota {
  id: number;
  texto: string;
  autor_nombre: string | null;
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
  /** Meta avisó que llegó, o que lo leyó (doc 28 §68). */
  entregado_en?: string | null;
  leido_en?: string | null;
}

/** Lo mínimo de un mensaje que salió, para saber si ya está. */
export type YaSalio = {
  id: number;
  id_externo: string | null;
  texto: string | null;
};
