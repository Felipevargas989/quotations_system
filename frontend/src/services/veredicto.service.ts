import { API_ROUTES } from "../constants/api.routes";
import { apiRequest } from "./api";

/** «Validar todo» como se ve (decisión 159 del doc 17, 02-12): el motor
 *  calcula una fila por requisito con un solo estado y el cartel; la
 *  pantalla solo los pinta. */
export type EstadoDeLaFila =
  | "falta"
  | "vencido"
  | "firmar"
  | "corregir"
  | "sin_leer"
  | "revisar"
  | "listo"
  | "pendiente";

export interface FilaDelVeredicto {
  que: string;
  estado: EstadoDeLaFila;
  detalle: string[];
  donde: string;
  de: "ia" | "hecho";
}

export interface VeredictoDeLaValidacion {
  cartel:
    | "validando"
    | "sin_validar"
    | "no"
    | "sin_leer"
    | "vieja"
    | "avisos"
    | "listo";
  filas: FilaDelVeredicto[];
  vigente: boolean;
  cambios: string[];
  /** Documentos del ZIP que la última validación leyó enteros, de cuántos
   *  lleva (decisión 159.2). Un motor de antes no lo trae. */
  lectura?: { leidos: number; de: number };
  validacion: {
    id: number;
    estado: "procesando" | "listo" | "error";
    creado_en: string;
    terminado_en: string | null;
    costo_usd: number | null;
    error: string | null;
    resumen: string | null;
    archivos_leidos: number;
    no_leidos: Array<{ nombre: string; motivo: string }>;
  } | null;
}

export const getVeredicto = async (id: number) =>
  (await apiRequest(
    `${API_ROUTES.OPORTUNIDADES}/${id}/validacion/veredicto`,
    "GET",
  )) as VeredictoDeLaValidacion;
