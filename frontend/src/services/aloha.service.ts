import { apiRequest } from "./api";
import type { MedioDePago } from "../constants/facturacion";
import type { Receptor } from "./facturas.service";
import type { Solicitud } from "./solicitudes.service";

/**
 * «POR BOLETEAR» DESDE ALOHA (doc 26 §4 y §5). Lo pagado en Aloha menos lo
 * ya boleteado, apenas se registra el pago. El monto lo pone
 * Aloha; recepción elige el medio de pago y el correo.
 */

const base = "/facturacion/aloha";

export interface ReservaPorBoletear {
  reserva_id: string;
  codigo: string | null;
  cabana: string | null;
  numero: string | null;
  huesped: string | null;
  correo: string | null;
  llegada: string | null;
  salida: string | null;
  noches: number | null;
  estado: string | null;
  total: number;
  pagado: number;
  saldo: number;
  boleteado: number;
  /** En pesos; 0 si la reserva está en otra moneda. */
  por_boletear: number;
  /** Doc 26 §4.3: la moneda de la reserva (Booking manda «USD») y lo
   *  pagado en ella. */
  moneda?: string;
  pagado_en_moneda?: number | null;
  /** Falta boletear y los pesos los escribe quien emite. */
  pide_monto?: boolean;
  /** Hay una solicitud por aprobar o una boleta enviándose. */
  en_camino: boolean;
  /** Doc 26 §5.6: hizo check-in en Aloha, o pasó su llegada sin
   *  check-in. Nada: aún no llega (solo con un documento en camino). */
  motivo: "check_in" | "sin_check_in" | null;
  /** Pasó el día de la llegada y sigue sin boletear (ámbar). */
  atrasada: boolean;
  /** De qué OTA viene, si se sabe. */
  canal_nombre?: string | null;
  /** Doc 26 §7: con qué pagó, si recepción ya registró el pago. */
  medio_cobrado?: MedioDePago | null;
  /** Boleteado de más: un pago revertido después de boletear (rojo). */
  revisar: boolean;
}

export const getPorBoletearAloha = async (): Promise<{
  conectado: boolean;
  reservas: ReservaPorBoletear[];
}> =>
  (await apiRequest(`${base}/por-boletear`, "GET")) as {
    conectado: boolean;
    reservas: ReservaPorBoletear[];
  };

export const boletearReserva = async (
  reservaId: string,
  datos: {
    correo: string;
    medio_de_pago: MedioDePago;
    /** Doc 26 §4.1: «Emitir DTE», boleta o factura (con su receptor). */
    tipo: "boleta" | "factura";
    receptor?: Receptor;
    /** §4.3: los pesos cobrados, solo en otra moneda. */
    monto?: number;
  },
): Promise<{
  solicitud?: Solicitud;
  boleta?: { id: number; folio: number | null; estado?: string } | null;
  factura?: { id: number; folio: number | null } | null;
  aviso?: string | null;
}> =>
  (await apiRequest(
    `${base}/reservas/${encodeURIComponent(reservaId)}/boleta`,
    "POST",
    datos,
  )) as {
    solicitud?: Solicitud;
    boleta?: { id: number; folio: number | null; estado?: string } | null;
    factura?: { id: number; folio: number | null } | null;
    aviso?: string | null;
  };

/** §9.81: el teléfono (y el correo) del huésped, leído de Aloha en el
 *  momento, para la reserva sin correo. Nulos si Aloha no los tiene. */
export const getContactoDeReserva = async (
  reservaId: string,
): Promise<{ telefono: string | null; correo: string | null }> =>
  (await apiRequest(
    `${base}/reservas/${encodeURIComponent(reservaId)}/contacto`,
    "GET",
  )) as { telefono: string | null; correo: string | null };

/** Doc 26 §4.2: «Ya está boleteada» (boleteada fuera de Eventia). Nunca
 *  recepción. */
export const marcarYaBoleteada = async (
  reservaId: string,
  /** §4.3: los pesos del documento, solo en otra moneda. */
  monto?: number,
): Promise<{ boleteado_fuera: number }> =>
  (await apiRequest(
    `${base}/reservas/${encodeURIComponent(reservaId)}/ya-boleteada`,
    "POST",
    monto ? { monto } : {},
  )) as { boleteado_fuera: number };

/**
 * CERRAR CABAÑAS EN ALOHA (doc 26 §5.4). Al aceptar una cotización con
 * alojamiento: las noches y cuántas cabañas de cada tipo; Eventia crea en
 * Aloha una reserva a $0 por cabaña y la puede deshacer.
 */
export interface TipoDeCabana {
  unit_id: string;
  nombre: string;
  capacidad: number;
  libres: number;
}

export interface CierreDeCabana {
  id: number;
  unit_id: string;
  tipo: string;
  llegada: string;
  salida: string;
  aloha_reserva_id: string;
  codigo: string | null;
  estado: "cerrada" | "cancelada";
}

export interface CierresDeLaCotizacion {
  conectado: boolean;
  cotizacion: { id: string; numero: number; cliente: string | null };
  propuesta: {
    llegada: string;
    salida: string;
    noches: number;
    personas: number;
  } | null;
  /** La propuesta sale del alojamiento de la cotización (si no, es la
   *  noche del evento y al aceptar no se ofrece). */
  desdeAlojamiento?: boolean;
  tipos: TipoDeCabana[];
  sugerencia: Record<string, number>;
  cierres: CierreDeCabana[];
}

const cierres = "/aloha/cierres";

export const getCierresDeCabanas = async (
  quotationId: string,
): Promise<CierresDeLaCotizacion> =>
  (await apiRequest(
    `${cierres}/${encodeURIComponent(quotationId)}`,
    "GET",
  )) as CierresDeLaCotizacion;

export interface ResumenDeCabanas {
  conectado: boolean;
  conAlojamiento: boolean;
  cerradas: number;
}

/** Para el botón «Cabañas en Aloha»: si está conectado, si la cotización
 *  trae alojamiento y cuántas cerradas. */
export const getResumenDeCabanas = async (
  quotationId: string,
): Promise<ResumenDeCabanas> =>
  (await apiRequest(
    `${cierres}/${encodeURIComponent(quotationId)}/resumen`,
    "GET",
  )) as ResumenDeCabanas;

export const cerrarCabanas = async (
  quotationId: string,
  datos: {
    llegada: string;
    salida: string;
    cantidades: { unit_id: string; cantidad: number }[];
  },
): Promise<{ cerradas: string[]; aviso: string | null }> =>
  (await apiRequest(
    `${cierres}/${encodeURIComponent(quotationId)}`,
    "POST",
    datos,
  )) as { cerradas: string[]; aviso: string | null };

export const deshacerCierres = async (
  quotationId: string,
): Promise<{ canceladas: number; aviso: string | null }> =>
  (await apiRequest(
    `${cierres}/${encodeURIComponent(quotationId)}`,
    "DELETE",
  )) as { canceladas: number; aviso: string | null };
