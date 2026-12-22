import { API_ROUTES } from "../constants/api.routes";
import { apiRequest } from "./api";

/** La bandeja de los canales de afuera (doc 28): Messenger e Instagram. */

export type TipoDeCanal = "messenger" | "instagram" | "prueba";

export interface Canal {
  id: number;
  tipo: TipoDeCanal;
  nombre: string;
  activo: boolean;
  ultimo_error: string | null;
}

export interface Conversacion {
  id: number;
  canal_id: number;
  contacto_nombre: string | null;
  estado: "belia" | "persona" | "cerrada";
  sin_leer: number;
  ultimo_mensaje: string | null;
  ultimo_mensaje_en: string | null;
  ultimo_sentido: "entra" | "sale" | null;
  ultimo_del_cliente_en: string | null;
  /** Fuera de «Abiertas» hasta esa hora. Ya pasada, es un recordatorio. */
  pospuesta_hasta: string | null;
  /** Quién está a cargo; null = nadie. */
  asignada_a: string | null;
  asignada_nombre: string | null;
  created_at: string;
}

/** Solo del equipo: el cliente nunca la recibe. */
export interface Nota {
  id: number;
  texto: string;
  autor_nombre: string | null;
  created_at: string;
}

export interface Mensaje {
  id: number;
  sentido: "entra" | "sale";
  autor: "cliente" | "persona" | "belia" | "afuera";
  autor_nombre: string | null;
  texto: string | null;
  adjuntos: { tipo: string; url: string | null }[];
  estado: "recibido" | "enviando" | "enviado" | "fallo" | "borrado";
  error: string | null;
  enviado_en: string;
}

export interface RespuestaGuardada {
  id: number;
  atajo: string;
  texto: string;
}

export type Vista =
  | "abiertas"
  | "sin_responder"
  | "pospuestas"
  | "cerradas"
  | "todas";
export type Orden = "nuevas" | "antiguas";
export type ACargoDe = "todos" | "mias" | "sin_asignar";

const BASE = API_ROUTES.CONVERSACIONES;

export const getBandeja = async (vista: Vista, orden: Orden, de: ACargoDe) => {
  const filtro =
    vista === "sin_responder"
      ? "vista=abiertas&sin_responder=si"
      : `vista=${vista}`;
  return (await apiRequest(
    `${BASE}?${filtro}&orden=${orden}&de=${de}`,
    "GET",
  )) as {
    conversaciones: Conversacion[];
    /** Cuántas abiertas esperan respuesta, en todos los canales. */
    sin_responder: number;
    canales: Canal[];
  };
};

export const getChat = async (id: number) =>
  (await apiRequest(`${BASE}/${String(id)}`, "GET")) as {
    conversacion: Conversacion;
    mensajes: Mensaje[];
    notas: Nota[];
  };

/** El número del menú: cuántos chats esperan respuesta. */
export const getSinResponder = async () =>
  (await apiRequest(`${BASE}/sin-responder`, "GET")) as {
    sin_responder: number;
  };

export const getEquipo = async (id: number) =>
  (await apiRequest(`${BASE}/${String(id)}/equipo`, "GET")) as {
    id: string;
    nombre: string;
  }[];

/** `null`: queda sin nadie a cargo. */
export const asignar = async (id: number, persona: string | null) =>
  apiRequest(`${BASE}/${String(id)}/asignar`, "PATCH", { persona });

export const anotar = async (id: number, texto: string) =>
  apiRequest(`${BASE}/${String(id)}/notas`, "POST", { texto });

export const marcarLeida = async (id: number) =>
  apiRequest(`${BASE}/${String(id)}/leida`, "POST", {});

export const responder = async (id: number, texto: string) =>
  (await apiRequest(`${BASE}/${String(id)}/responder`, "POST", {
    texto,
  })) as { enviado: boolean; motivo: string | null };

export const cambiarEstado = async (
  id: number,
  estado: "persona" | "cerrada",
) => apiRequest(`${BASE}/${String(id)}/estado`, "PATCH", { estado });

/** `null`: vuelve a la bandeja ahora. */
export const posponer = async (id: number, hasta: string | null) =>
  apiRequest(`${BASE}/${String(id)}/posponer`, "PATCH", { hasta });

export const getRespuestas = async () =>
  (await apiRequest(`${BASE}/respuestas`, "GET")) as RespuestaGuardada[];

export const guardarRespuesta = async (r: {
  id?: number;
  atajo: string;
  texto: string;
}) =>
  (await apiRequest(
    `${BASE}/respuestas${r.id ? `/${String(r.id)}` : ""}`,
    r.id ? "PATCH" : "POST",
    { atajo: r.atajo, texto: r.texto },
  )) as RespuestaGuardada[];

export const borrarRespuesta = async (id: number) =>
  (await apiRequest(
    `${BASE}/respuestas/${String(id)}`,
    "DELETE",
  )) as RespuestaGuardada[];

export const conectarCanal = async (llave: string) =>
  (await apiRequest(`${BASE}/canales`, "POST", { llave })) as Canal[];

export const desconectarCanal = async (id: number) =>
  (await apiRequest(`${BASE}/canales/${String(id)}`, "DELETE")) as Canal[];
