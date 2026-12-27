import { apiRequest } from "./api";
import type { ResultadoPorWhatsapp } from "./seguimientoPorWhatsapp.service";

// «GENERAR SEGUIMIENTOS» (doc 28 §91): qué le toca a cada cotización, lo que
// se le escribiría y el envío.

const BASE = "/conversaciones/seguimientos";

export interface FilaDeSeguimiento {
  id: string;
  quotation_number: number;
  cliente: string;
  contacto: string;
  telefono: string | null;
  /** AAAA-MM-DD. */
  evento: string | null;
  grupo: "enviar" | "llamar" | "todavia_no";
  via: "correo" | "whatsapp" | null;
  /** Por qué sale por WhatsApp. */
  porque: string | null;
  /** Por qué no se envía. */
  motivo: string | null;
  /** Seguimientos seguidos sin que conteste, por cualquier medio. */
  van: number;
  /** AAAA-MM-DD del último. */
  ultimo: string | null;
  chat: number | null;
  /** Lo que saldría por WhatsApp. */
  texto: string | null;
}

export interface CorreoEscrito {
  buzon: string;
  para: string;
  cc: string[];
  /** El correo sobre el que se contesta; null, va uno nuevo. */
  sobre: string | null;
  asunto: string;
  texto: string;
  resumen: string;
  nota: string;
  /** Es el buzón personal de otra persona: lo envía ella. */
  queda_de_borrador: boolean;
  /** Del más nuevo al más viejo. */
  hilo: { id: string; de: string; fecha: string; texto: string }[];
}

export interface EscritoPorBela {
  /** Por qué no lo escribió. */
  motivo: string | null;
  /** Al leer el hilo puede tocarle otra cosa que lo que decía la lista. */
  grupo: FilaDeSeguimiento["grupo"];
  correo: CorreoEscrito | null;
}

export interface ResultadoPorCorreo {
  accion: "enviado" | "borrador";
  para: string;
  buzon: string;
  chat: number | null;
}

export const getSeguimientos = async () =>
  (await apiRequest(BASE, "GET")) as FilaDeSeguimiento[];

export const escribirSeguimiento = async (id: string) =>
  (await apiRequest(`${BASE}/${id}/escribir`, "POST", {})) as EscritoPorBela;

export const enviarPorCorreo = async (
  id: string,
  {
    texto,
    asunto,
    sobre,
    nota,
    resumen,
  }: Pick<CorreoEscrito, "texto" | "asunto" | "sobre" | "nota" | "resumen">,
) =>
  (await apiRequest(`${BASE}/${id}/correo`, "POST", {
    texto,
    asunto,
    sobre,
    nota,
    resumen,
  })) as ResultadoPorCorreo;

export const enviarPorWhatsapp = async (id: string) =>
  (await apiRequest(
    `${BASE}/${id}/whatsapp`,
    "POST",
    {},
  )) as ResultadoPorWhatsapp;
