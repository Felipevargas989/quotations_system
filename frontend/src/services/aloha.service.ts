import { apiRequest } from "./api";
import type { MedioDePago } from "../constants/facturacion";
import type { Solicitud } from "./solicitudes.service";

/**
 * «POR BOLETEAR» DESDE ALOHA (doc 26 §4). Lo pagado en Aloha menos lo ya
 * boleteado, de las reservas que hicieron check-in. El monto lo pone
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
  por_boletear: number;
  /** Hay una solicitud por aprobar o una boleta enviándose. */
  en_camino: boolean;
  /** Pasó el día de llegada y sigue sin boletear (ámbar). */
  atrasada: boolean;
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
  datos: { correo: string; medio_de_pago: MedioDePago },
): Promise<{
  solicitud?: Solicitud;
  boleta?: { id: number; folio: number | null } | null;
  aviso?: string | null;
}> =>
  (await apiRequest(
    `${base}/reservas/${encodeURIComponent(reservaId)}/boleta`,
    "POST",
    datos,
  )) as {
    solicitud?: Solicitud;
    boleta?: { id: number; folio: number | null } | null;
    aviso?: string | null;
  };
