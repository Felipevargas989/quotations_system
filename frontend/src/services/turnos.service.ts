import { API_ROUTES } from "../constants/api.routes";
import { apiRequest } from "./api";

// CONFIRMAR TURNOS DESDE UN LINK (doc 10 §27, 12-12-2026).

export type EstadoDelTurno = "si" | "no" | "pendiente";

// ---- Lo que ve la persona ----

export interface TurnoDeLaPersona {
  turno: number;
  /** La huella de lo que tiene en pantalla: si el turno cambió, el motor no
   *  acepta la respuesta. */
  firma: string;
  dia: string;
  entrada: string | null;
  salida: string | null;
  monto: number | null;
  cargo: string | null;
  estado: EstadoDelTurno;
}

export interface MisTurnos {
  empresa: {
    nombre: string;
    logo: string | null;
    color: string;
    whatsapp: string | null;
  };
  nombre: string;
  vence: string;
  turnos: TurnoDeLaPersona[];
}

export const verMisTurnos = async (codigo: string) =>
  (await apiRequest(`${API_ROUTES.TURNOS_PUBLICOS}/ver`, "POST", {
    codigo,
  })) as MisTurnos;

export const responderTurnos = async (
  codigo: string,
  respuestas: { turno: number; firma: string; respuesta: EstadoDelTurno }[],
) =>
  (await apiRequest(`${API_ROUTES.TURNOS_PUBLICOS}/responder`, "POST", {
    codigo,
    respuestas,
  })) as MisTurnos;

// ---- Lo que ve el equipo, en la ficha y en Planificación ----

export interface PersonaConTurnos {
  person_id: number;
  nombre: string;
  bloqueada: boolean;
  tiene_telefono: boolean;
  cargos: string[];
  turnos: {
    id: number;
    day: string;
    starts_at: string | null;
    ends_at: string | null;
    amount: number | null;
    evento: string | null;
    estado: EstadoDelTurno;
  }[];
  enlace: {
    url: string;
    whatsapp: string | null;
    enviado_en: string | null;
    abierto_en: string | null;
  } | null;
}

interface Confirmaciones {
  personas: PersonaConTurnos[];
}

export const getConfirmaciones = async (
  desde: string,
  hasta: string,
  persona?: number,
) =>
  (await apiRequest(
    `${API_ROUTES.TURNOS}?desde=${desde}&hasta=${hasta}${persona ? `&persona=${String(persona)}` : ""}`,
    "GET",
  )) as Confirmaciones;

export const prepararEnlaces = async (
  desde: string,
  hasta: string,
  persona?: number,
) =>
  (await apiRequest(`${API_ROUTES.TURNOS}/enlaces`, "POST", {
    desde,
    hasta,
    persona,
  })) as Confirmaciones;

export const marcarEnviado = async (personId: number) =>
  apiRequest(`${API_ROUTES.TURNOS}/enlaces/${personId}/enviado`, "POST", {});
