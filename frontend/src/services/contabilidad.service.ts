import { API_ROUTES } from "../constants/api.routes";
import { api, apiRequest } from "./api";

// Contabilidad y caja (doc 29): el motor entrega las tablas armadas, con un
// valor por mes en el orden de `meses`.

export type TipoDeDetalle = "resultado" | "caja" | "balance";

export type Fila = { clave: string; nombre: string; valores: number[] };
export type Grupo = Fila & { esTotal?: boolean; filas: Fila[] };

export type PanelDeContabilidad = {
  meses: string[];
  mesEnCurso: string | null;
  carga: { origen: string; asientos: number; hechaEn: string } | null;
  /** Cuándo se calculó el forecast; nulo si viene en el archivo. */
  forecastEn?: string | null;
  resultado: Grupo[];
  caja: {
    grupos: Grupo[];
    inicial: number[];
    flujo: number[];
    saldo: number[];
  };
  /** Solo hasta el mes en curso. */
  balance: {
    activo: Grupo[];
    pasivo: Grupo[];
    patrimonio: Grupo[];
    totalActivo: number[];
    totalPasivo: number[];
    totalPatrimonio: number[];
  };
};

export type LineaDelDetalle = {
  nombre: string;
  mes: string;
  monto: number;
  proyectado: boolean;
};

export const getPanelDeContabilidad = (): Promise<PanelDeContabilidad> =>
  apiRequest(`${API_ROUTES.CONTABILIDAD}/panel`, "GET");

export const getDetalleDeContabilidad = (
  tipo: TipoDeDetalle,
  clave: string,
): Promise<LineaDelDetalle[]> =>
  apiRequest(`${API_ROUTES.CONTABILIDAD}/detalle`, "GET", undefined, {
    tipo,
    clave,
  });

export const cargarLibros = async (
  archivo: File,
): Promise<{ asientos: number }> => {
  const form = new FormData();
  form.append("file", archivo);
  const { data } = await api.request({
    url: `${API_ROUTES.CONTABILIDAD}/libros`,
    method: "POST",
    data: form,
    headers: { "Content-Type": undefined },
    timeout: 2 * 60 * 1000,
  });
  return data;
};
