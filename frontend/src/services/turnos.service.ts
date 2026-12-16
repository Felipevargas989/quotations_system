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
  hoy: string;
  /** Sin RUT en su ficha no hay clave para «Mis pagos». */
  tiene_rut: boolean;
  /** Los días que ya trabajó. Sin montos: esos van con la clave. */
  trabajados: string[];
  /** De hoy en adelante. */
  turnos: TurnoDeLaPersona[];
}

/** Una línea de «Mis pagos» (doc 10 §27.1). */
export interface LineaDePago {
  dia: string;
  cargo: string | null;
  /** null = el monto de ese día todavía no se define. */
  jornada: number | null;
  propina: number;
  total: number | null;
}

/** Lo pagado en una nómina: calza con un abono del banco. */
export interface Transferencia {
  pagado_el: string | null;
  total: number;
  dias: number;
  lineas: LineaDePago[];
}

export interface PagosDeLaPersona {
  saldo: number;
  dias: number;
  por_pagar: LineaDePago[];
  transferencias: Transferencia[];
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

/** La clave va en el cuerpo, nunca en la dirección. */
export const verMisPagos = async (codigo: string, clave: string) =>
  (await apiRequest(`${API_ROUTES.TURNOS_PUBLICOS}/pagos`, "POST", {
    codigo,
    clave,
  })) as PagosDeLaPersona;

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

/** El link de una persona, tenga o no turnos por venir (§27.2). */
export const linkDePersona = async (personId: number) =>
  (
    (await apiRequest(
      `${API_ROUTES.TURNOS}/enlaces/${String(personId)}`,
      "POST",
      {},
    )) as { url: string }
  ).url;

export const marcarEnviado = async (personId: number) =>
  apiRequest(`${API_ROUTES.TURNOS}/enlaces/${personId}/enviado`, "POST", {});
