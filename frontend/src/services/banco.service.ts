import { API_ROUTES } from "../constants/api.routes";
import { api, apiRequest } from "./api";

// El banco y sus cruces (doc 29 §8): cada movimiento con su documento.

export type Cruce = {
  grupo: string;
  clase: string;
  detalle: string;
  monto: number;
  folio: number | null;
  proveedor: string | null;
};

export type FacturaPorPagar = {
  id: number;
  folio: number;
  tipo: number;
  rut: string;
  proveedor: string;
  fecha: string;
  total: number;
  /** Lo que todavía se debe. */
  saldo: number;
};

export type Movimiento = {
  id: number;
  banco: string;
  fecha: string;
  glosa: string;
  /** Positivo entra, negativo sale. */
  monto: number;
  cruces: Cruce[];
};

export type MovimientoPendiente = Movimiento & {
  en_espera: boolean;
  falta: number;
  propuesta: { facturas: FacturaPorPagar[]; por: string } | null;
};

export type MovimientoCruzado = Movimiento & {
  grupo: string;
  hecho_por: string | null;
  hecho_en: string;
};

export type CuentaDeBanco = {
  banco: string;
  saldo: number;
  saldo_al: string | null;
  leido_en: string;
};

export type Banco = {
  cuentas: CuentaDeBanco[];
  pendientes: MovimientoPendiente[];
};

export type NuevoCruce = {
  movimiento: number;
  clase: string;
  facturas?: number[];
  detalle?: string;
};

export const LLAVE_DEL_BANCO = ["banco"] as const;

export const getBanco = (): Promise<Banco> =>
  apiRequest(API_ROUTES.BANCO, "GET");

export const getPorPagar = (): Promise<FacturaPorPagar[]> =>
  apiRequest(`${API_ROUTES.BANCO}/por-pagar`, "GET");

export const getCruzados = (mes: string): Promise<MovimientoCruzado[]> =>
  apiRequest(`${API_ROUTES.BANCO}/cruzados`, "GET", undefined, { mes });

export const cruzarMovimiento = (
  cruce: NuevoCruce,
): Promise<{ grupo: string }> =>
  apiRequest(`${API_ROUTES.BANCO}/cruces`, "POST", cruce);

export const deshacerCruce = (grupo: string): Promise<{ ok: true }> =>
  apiRequest(`${API_ROUTES.BANCO}/cruces/${grupo}`, "DELETE");

export const dejarEnEspera = (
  id: number,
  en_espera: boolean,
): Promise<{ ok: true }> =>
  apiRequest(`${API_ROUTES.BANCO}/movimientos/${id}`, "PATCH", { en_espera });

export const cargarBanco = async (
  archivo: File,
): Promise<{
  movimientos: number;
  facturas: number;
  cruces: number;
  /** Los que se cruzaron solos. */
  solos: number;
}> => {
  const form = new FormData();
  form.append("file", archivo);
  const { data } = await api.request({
    url: `${API_ROUTES.BANCO}/cargar`,
    method: "POST",
    data: form,
    headers: { "Content-Type": undefined },
    timeout: 2 * 60 * 1000,
  });
  return data;
};
