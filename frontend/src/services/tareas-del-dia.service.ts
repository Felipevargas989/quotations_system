import { API_ROUTES } from "../constants/api.routes";
import { apiRequest } from "./api";

// LAS TAREAS DEL PLAN DEL DÍA (doc 10 §21, 05-12-2026): Tarea AM y PM de
// cada persona y el recuadro de tareas generales. Vacío = sin fila.

export interface TareasDeLaPersona {
  person_id: number;
  tareas_am: string | null;
  tareas_pm: string | null;
}

export interface TareasDelDia {
  personas: TareasDeLaPersona[];
  generales: string | null;
}

const base = (fecha: string) => `${API_ROUTES.PEOPLE}/plan-del-dia/${fecha}`;

export const getTareasDelDia = async (fecha: string) =>
  (await apiRequest(`${base(fecha)}/tareas`, "GET")) as TareasDelDia;

export const guardarTareasDeLaPersona = async (
  fecha: string,
  personId: number,
  tareas: { tareas_am: string | null; tareas_pm: string | null },
) =>
  (await apiRequest(
    `${base(fecha)}/tareas/${String(personId)}`,
    "PUT",
    tareas,
  )) as TareasDeLaPersona;

export const guardarTareasGenerales = async (
  fecha: string,
  texto: string | null,
) =>
  (await apiRequest(`${base(fecha)}/generales`, "PUT", { texto })) as {
    generales: string | null;
  };
