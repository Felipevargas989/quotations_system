import { API_ROUTES } from "../constants/api.routes";
import { api, apiRequest } from "./api";

// El F29 de cada mes (doc 29 §9): lo calcula el motor, no se presenta ni se paga.

export type Resumen = {
  tipo: number;
  n: number;
  neto: number;
  exento: number;
  iva: number;
};

export type MesDeImpuestos = {
  mes: string;
  estado: "declarado" | "pagado" | "por_declarar";
  vence: string;
  debito: number;
  compras: number;
  saldoAnterior: number;
  iva: number;
  saldoSiguiente: number;
  anticipoAnterior: number;
  anticipoDelMes: number;
  anticipoUsado: number;
  anticipoSiguiente: number;
  base: number;
  /** Nula si ningún F29 presentado la trae. */
  tasa: number | null;
  ppm: number;
  honorarios: number;
  sueldos: number;
  sueldosConfirmados: boolean;
  total: number;
  declarado: number | null;
  pagado: { monto: number; fecha: string } | null;
  saldoSinUsar: number;
  siSeCorrige: { total: number; saldoSiguiente: number } | null;
  registroAl: string | null;
  documentos: {
    ventas: Resumen[];
    compras: Resumen[];
    sinAceptar: Resumen[];
    anticipos: {
      proveedor: string;
      folio: number;
      fecha: string;
      monto: number;
    }[];
    honorarios: {
      nombre: string;
      folio: number;
      fecha: string;
      bruto: number;
      retencion: number;
    }[];
  };
};

export const LLAVE_DE_IMPUESTOS = ["impuestos"] as const;

export const getImpuestos = (): Promise<MesDeImpuestos[]> =>
  apiRequest(API_ROUTES.IMPUESTOS, "GET");

export const guardarImpuestoUnico = (datos: {
  mes: string;
  monto: number;
}): Promise<{ ok: true }> =>
  apiRequest(`${API_ROUTES.IMPUESTOS}/sueldos`, "PATCH", datos);

export const cargarImpuestos = async (
  archivo: File,
): Promise<{ meses: number }> => {
  const form = new FormData();
  form.append("file", archivo);
  const { data } = await api.request({
    url: `${API_ROUTES.IMPUESTOS}/cargar`,
    method: "POST",
    data: form,
    headers: { "Content-Type": undefined },
  });
  return data;
};
