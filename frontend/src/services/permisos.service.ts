import { API_ROUTES } from "../constants/api.routes";
import { Permiso, UserRole } from "../constants/permissions";
import { apiRequest } from "./api";
import type { TipoDeCanal } from "./conversaciones.service";

// LOS PERMISOS POR CARGO (doc 22, 05-11-2026): la pantalla de Mi empresa →
// Usuarios → Permisos por cargo. El catálogo, los nombres y lo de fábrica
// los manda el motor: la pantalla pinta lo que recibe.

export interface CeldaDePermiso {
  prendido: boolean;
  fabrica: boolean;
}

export interface FilaDePermisos {
  clave: Permiso;
  /** comercial, operacion, facturacion o administracion. */
  area: string;
  nombre: string;
  /** 'fijo': Mi empresa y Usuarios. 'plan': el plan no lo trae. 'dueno':
   *  reservado al súper administrador de la empresa (doc 22 §10). */
  candado: "fijo" | "plan" | "dueno" | null;
  celdas: Record<UserRole, CeldaDePermiso>;
}

/** Un tipo de cliente de la empresa con sus cuatro celdas (doc 22 §9). */
export interface FilaDeTipo {
  id: number;
  nombre: string;
  celdas: Record<UserRole, CeldaDePermiso>;
}

/** Un canal de Conversaciones (doc 28 §14). */
export interface FilaDeCanal {
  id: number;
  tipo: TipoDeCanal;
  nombre: string;
  celdas: Record<UserRole, CeldaDePermiso>;
  /** Privado: solo estas personas. null = manda el cargo. */
  soloPara: string[] | null;
  editable: boolean;
}

export interface PersonaDelCanal {
  id: string;
  nombre: string;
  cargo: UserRole;
}

export interface UltimoCambio {
  quien: string | null;
  cuando: string;
  accion: "cambio" | "fabrica";
  cargo: UserRole | null;
  permiso: string | null;
  prendido: boolean | null;
}

export interface PantallaDePermisos {
  cargos: UserRole[];
  permisos: FilaDePermisos[];
  /** Los tipos de cliente de la empresa, en su orden. Un motor sin el
   *  §9 no los manda. */
  tipos?: FilaDeTipo[];
  /** Sin el módulo Conversaciones, vacíos. */
  canales?: FilaDeCanal[];
  personas?: PersonaDelCanal[];
  /** El nombre del súper administrador de la empresa, o null si no tiene
   *  (doc 22 §10). Un motor anterior no lo manda. */
  superAdministrador?: string | null;
  deFabrica: boolean;
  ultimoCambio: UltimoCambio | null;
}

export const getPermisos = async (): Promise<PantallaDePermisos> =>
  (await apiRequest(API_ROUTES.PERMISOS, "GET")) as PantallaDePermisos;

export const cambiarPermiso = async (cambio: {
  cargo: UserRole;
  permiso: Permiso;
  prendido: boolean;
}): Promise<PantallaDePermisos> =>
  (await apiRequest(API_ROUTES.PERMISOS, "PUT", cambio)) as PantallaDePermisos;

export const cambiarTipo = async (cambio: {
  cargo: UserRole;
  tipo: number;
  prendido: boolean;
}): Promise<PantallaDePermisos> =>
  (await apiRequest(
    API_ROUTES.PERMISOS_TIPOS,
    "PUT",
    cambio,
  )) as PantallaDePermisos;

export const cambiarCanal = async (cambio: {
  cargo: UserRole;
  canal: number;
  prendido: boolean;
}): Promise<PantallaDePermisos> =>
  (await apiRequest(
    API_ROUTES.PERMISOS_CANALES,
    "PUT",
    cambio,
  )) as PantallaDePermisos;

/** Solo para esas personas; con `null`, vuelve a mandar el cargo. */
export const canalPrivado = async (
  canal: number,
  personas: string[] | null,
): Promise<PantallaDePermisos> =>
  (await apiRequest(
    `${API_ROUTES.PERMISOS_CANALES}/${String(canal)}/personas`,
    "PUT",
    { personas },
  )) as PantallaDePermisos;

export const volverAFabrica = async (): Promise<PantallaDePermisos> =>
  (await apiRequest(API_ROUTES.PERMISOS_FABRICA, "POST")) as PantallaDePermisos;
