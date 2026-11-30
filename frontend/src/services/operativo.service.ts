import { API_ROUTES } from "../constants/api.routes";
import { apiRequest } from "./api";

// EL DASHBOARD OPERATIVO (30-11-2026, mapa 13 §9). La cuenta la hace el
// motor (`analytics/operativo`): de hoy a 15 días; la pantalla recorta el
// rango que elige Felipe (mañana, esta semana, 7 o 15 días).

export type EstadoDeLaGente =
  | "sin_gente"
  | "faltan"
  | "por_confirmar"
  | "con_gente";

export interface ProveedorDelEvento {
  supplierId: number;
  proveedor: string;
  /** Para coordinar directo por WhatsApp, si el proveedor lo tiene. */
  telefono: string | null;
  servicios: string[];
  coordinado: { por: string | null; en: string } | null;
}

export interface EventoOperativo {
  id: string;
  numero: number | null;
  cliente: string | null;
  /** AAAA-MM-DD (fecha del evento, medianoche UTC). */
  desde: string;
  hasta: string;
  personas: number | null;
  gente: {
    estado: EstadoDeLaGente;
    puestos: number;
    vacias: number;
    porConfirmar: number;
  };
  proveedores: ProveedorDelEvento[];
  sinProveedor: string[];
  cuotasVencidas: number;
  sinAbono: boolean;
}

export interface CotizacionCorta {
  id: string;
  numero: number | null;
  cliente: string | null;
  fecha: string;
  personas: number | null;
  estado?: string;
  nota?: string | null;
}

export interface PanelOperativo {
  hoy: string;
  hasta: string;
  eventos: EventoOperativo[];
  sinCerrar: CotizacionCorta[];
  porCerrar: CotizacionCorta[];
}

export const getPanelOperativo = async (): Promise<PanelOperativo> =>
  (await apiRequest(API_ROUTES.ANALYTICS_OPERATIVO, "GET")) as PanelOperativo;

const rutaCoordinado = (quotationId: string, supplierId: number) =>
  `${API_ROUTES.ANALYTICS_OPERATIVO_COORDINADO}/${quotationId}/${supplierId}`;

export const marcarCoordinado = (quotationId: string, supplierId: number) =>
  apiRequest(rutaCoordinado(quotationId, supplierId), "POST");

export const desmarcarCoordinado = (quotationId: string, supplierId: number) =>
  apiRequest(rutaCoordinado(quotationId, supplierId), "DELETE");
