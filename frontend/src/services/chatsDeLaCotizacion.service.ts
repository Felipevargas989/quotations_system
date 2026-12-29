import { apiRequest } from "./api";
import type { TipoDeCanal } from "./conversaciones.service";

const BASE = "/conversaciones/de-la-cotizacion";

export interface ChatDeLaCotizacion {
  id: number;
  canal: TipoDeCanal;
  nombre: string | null;
  asunto: string | null;
  ultimo_mensaje: string | null;
  ultimo_mensaje_en: string | null;
  ultimo_sentido: "entra" | "sale" | null;
}

/** `es_de`: ya está unido a otro cliente. */
export type ChatParaVincular = ChatDeLaCotizacion & { es_de: string | null };

export const getChatsDeLaCotizacion = async (id: string) =>
  (await apiRequest(`${BASE}/${id}`, "GET")) as {
    chats: ChatDeLaCotizacion[];
    cotizaciones_del_cliente: number;
    se_puede_vincular: boolean;
  };

export const buscarChats = async (id: string, texto: string) =>
  (await apiRequest(
    `${BASE}/${id}/buscar?texto=${encodeURIComponent(texto)}`,
    "GET",
  )) as ChatParaVincular[];

export const vincularChat = async (id: string, chat: number) =>
  apiRequest(`${BASE}/${id}/vincular`, "POST", { chat });
