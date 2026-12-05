import { API_ROUTES } from "../constants/api.routes";
import { apiRequest } from "./api";

// EL SEMÁFORO QUE APRENDE (decisión 161 del doc 17; pasos 3 y 4 de la 113):
// las lecciones que la IA propone cada semana y la medición. Aparte de
// oportunidades.service.ts, que está en el tope de 800 líneas del portero.

export type Color = "verde" | "amarillo" | "rojo";
export type EstadoDeLeccion =
  | "propuesta"
  | "aprobada"
  | "rechazada"
  | "retirada";

export interface LeccionDelSemaforo {
  id: number;
  semana: string;
  texto: string;
  porque: string;
  casos: string[];
  efecto: "baja" | "sube";
  estado: EstadoDeLeccion;
  decidida_en: string | null;
  creado_en: string;
}

export interface Cuenta {
  descartadas: number;
  estudiadas: number;
  me_interesa: number;
  postuladas: number;
  ganadas: number;
}

export interface SemanaMedida {
  desde: string;
  hasta: string;
  colores: Record<Color, Cuenta>;
  verdes_tocadas: number;
  verdes_descartadas: number;
}

export interface CorridaDelSemaforo {
  semana: string;
  origen: "reloj" | "manual";
  estado: "corriendo" | "lista" | "error";
  decisiones: number | null;
  propuestas: number | null;
  costo_usd: number | string | null;
  error: string | null;
  terminado_en: string | null;
}

export interface ElSemaforo {
  lecciones: LeccionDelSemaforo[];
  semanas: SemanaMedida[];
  corrida: CorridaDelSemaforo | null;
  puede_proponer: boolean;
}

const BASE = `${API_ROUTES.OPORTUNIDADES}/semaforo`;

export const getElSemaforo = async () =>
  (await apiRequest(BASE, "GET")) as ElSemaforo;

export const proponerLecciones = async () =>
  (await apiRequest(`${BASE}/proponer`, "POST")) as { iniciada: boolean };

export const decidirLeccion = async (
  id: number,
  estado: "aprobada" | "rechazada" | "retirada",
) =>
  (await apiRequest(`${BASE}/lecciones/${id}`, "PATCH", {
    estado,
  })) as LeccionDelSemaforo;
