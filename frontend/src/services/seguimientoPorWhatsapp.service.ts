import type { TipoDeCanal } from "./conversaciones.service";
import type { SeguimientoPendiente } from "./quotations.service";
import { apiRequest } from "./api";

// EL SEGUIMIENTO DE UNA COTIZACIÓN POR WHATSAPP (doc 28 §90): sale desde el
// número de la empresa con una plantilla y queda en Comunicaciones.

const BASE = "/conversaciones/seguimiento";

/** Cómo saldría, para verlo antes de mandarlo. */
export interface VistaDelSeguimiento {
  /** Null: no hay un número desde donde escribir. */
  canal: { id: number; nombre: string; tipo: TipoDeCanal } | null;
  telefono: string | null;
  nombre: string;
  texto: string;
  /** ISO: cuándo se le mandó el anterior. */
  ya_enviado: string | null;
  /** Escribió hace menos de 24 horas: su chat, para responderle libre. */
  abierto: number | null;
}

export interface ResultadoPorWhatsapp {
  quotation_number: number;
  accion: "enviado" | "abierto" | "saltada";
  motivo: string | null;
  chat: number | null;
}

export const getPendientesPorWhatsapp = async () =>
  (await apiRequest(`${BASE}/pendientes`, "GET")) as SeguimientoPendiente[];

/** Los que WhatsApp aceptó y no entregó vuelven a pedir contacto. */
export const revisarLosDeWhatsapp = async () =>
  (await apiRequest(`${BASE}/revisar`, "POST", {})) as { cambiaron: string[] };

export const verSeguimientoPorWhatsapp = async (id: string) =>
  (await apiRequest(`${BASE}/${id}`, "GET")) as VistaDelSeguimiento;

export const enviarSeguimientoPorWhatsapp = async (
  id: string,
  opciones: { tanda?: boolean; otra_vez?: boolean } = {},
) =>
  (await apiRequest(`${BASE}/${id}`, "POST", opciones)) as ResultadoPorWhatsapp;
