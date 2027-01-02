import { API_ROUTES } from "../constants/api.routes";
import { apiRequest } from "./api";

// La cuenta del cliente (doc 19 §9.97): lo que debe, con y sin factura, y
// sus facturas. La calcula el motor; acá solo se lee.

export interface EventoDeLaCuenta {
  id: string;
  numero: number;
  tipo: string | null;
  fecha: string | null;
}

export interface DocumentoDeLaCuenta {
  id: number;
  tipo: number;
  folio: number | null;
  fecha: string | null;
  razon_social: string | null;
  total: number;
  evento: EventoDeLaCuenta | null;
}

export type PendienteDeLaCuenta =
  | (DocumentoDeLaCuenta & {
      clase: "documento";
      debe: number;
      vence: string | null;
    })
  | {
      clase: "sin_factura" | "facturado_fuera";
      debe: number;
      vence: string | null;
      evento: EventoDeLaCuenta;
    };

export interface CuentaDelCliente {
  debe: number;
  con_factura: number;
  sin_factura: number;
  pendientes: PendienteDeLaCuenta[];
  pagadas: DocumentoDeLaCuenta[];
  anuladas: (DocumentoDeLaCuenta & { nota: number | null })[];
  sin_evento: DocumentoDeLaCuenta[];
  /** Falso si la empresa no factura desde Eventia. */
  con_facturacion: boolean;
}

/** Nula si el cargo no ve los montos de este cliente. */
export const getCuentaDelCliente = async (clientId: string) => {
  const { cuenta } = (await apiRequest(
    `${API_ROUTES.CLIENTS}/${clientId}/cuenta`,
    "GET",
  )) as { cuenta: CuentaDelCliente | null };
  return cuenta;
};
