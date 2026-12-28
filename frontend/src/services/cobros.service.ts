import type { MedioDePago } from "../constants/facturacion";
import { apiRequest } from "./api";

/** EL COBRO DE LAS CABAÑAS EN RECEPCIÓN (doc 26 §7, 16-12-2026). */
const base = "/facturacion/aloha/cobros";

/** Quién le cobra al huésped, según de dónde viene la reserva. */
export type QuienCobra = "recepcion" | "canal" | "tarjeta_virtual";

/** Doc 26 §7.3: algo cobrado que no es alojamiento, con IVA. */
export interface ConceptoCobrado {
  nombre: string;
  cantidad: number;
  precio: number;
  tarifario_id: number | null;
  /** Comprado en recepción: no está en Aloha. */
  aparte?: boolean;
}

/** Del tarifario, u «Otro» con su nombre. `monto`, en «Otro» y en lo
 *  pendiente en Aloha. */
export interface ConceptoPedido {
  tarifario_id?: number;
  cantidad?: number;
  nombre?: string;
  monto?: number;
  aparte?: boolean;
}

export interface PagoDeCabana {
  id: number;
  monto: number;
  /** «tarjeta»: entró solo desde Aloha y falta decir débito o crédito. */
  medio: MedioDePago | "tarjeta";
  registrado_en: string;
  registrado_por_nombre: string | null;
  // Doc 26 §7.5, opcionales: el motor de antes no los manda.
  /** «aloha»: entró solo. */
  origen?: "aloha" | "eventia";
  /** «por_revisar»: no suma hasta que quien revisa decida. */
  entrada?: string | null;
  /** Los extras; lo demás es alojamiento. */
  conceptos?: ConceptoCobrado[] | null;
}

export interface CobroDeCabana {
  reserva_id: string;
  codigo: string | null;
  cabana: string | null;
  numero: string | null;
  huesped: string | null;
  llegada: string | null;
  salida: string | null;
  /** Hizo check-in en Aloha. */
  llego: boolean;
  canal: string | null;
  canal_nombre: string | null;
  quien: QuienCobra | null;
  total: number;
  moneda: string;
  pagado_antes: number;
  registrado: number;
  /** De lo registrado, lo comprado en recepción: no paga la reserva. */
  aparte?: number;
  /** Nulo en otra moneda: los pesos los escribe quien cobra. */
  falta: number | null;
  estado: "pendiente" | "parcial" | "pagada" | "ya_pagada" | "canal";
  pagos: PagoDeCabana[];
  /** El del huésped en Aloha, para prellenar. */
  correo?: string | null;
  /** Doc 26 §7.2: cómo va su boleta o factura. */
  documento?: DocumentoDeLaCabana | null;
}

export interface DocumentoDeLaCabana {
  /** Los pesos por pedir; 0 si no hay nada, o si aún no le toca. */
  por_pedir: number;
  /** En otra moneda con un abono previo: los pesos se escriben. */
  pide_monto: boolean;
  en_camino: boolean;
  boleteado: number;
  /** Lo pagado en pesos, con lo registrado en recepción. */
  pagado: number;
  /** 39 boleta, 33 factura; nulo si se hizo fuera de Eventia. */
  tipo: number | null;
}

export interface CanalDeVenta {
  canal: string;
  nombre: string;
  quien: QuienCobra | null;
}

export interface CobrosDeHoy {
  usa_aloha: boolean;
  caja_abierta: boolean;
  /** El día de hoy en Chile, «2026-12-16». */
  hoy?: string;
  canales: CanalDeVenta[];
  reservas: CobroDeCabana[];
  /** Las que llegan en los próximos 14 días: solo para mirar. */
  proximas?: CobroDeCabana[];
  /** Doc 26 §7.5: los pagos entran solos desde Aloha. */
  automatica?: boolean;
  /** Los que Aloha avisó hoy y todavía no se pudieron leer. */
  sin_leer?: number;
}

const deLaReserva = (id: string) =>
  `${base}/reservas/${encodeURIComponent(id)}`;

export const getCobros = async (): Promise<CobrosDeHoy> =>
  (await apiRequest(base, "GET")) as CobrosDeHoy;

export const registrarPago = async (
  reservaId: string,
  datos: {
    canal: string;
    monto: number;
    medio: MedioDePago;
    /** Una por ventana: dos clics no registran dos pagos. */
    llave: string;
    sin_saldo?: boolean;
    /** Un extra de una reserva que ya cobró el canal. */
    extra?: boolean;
    /** Qué es lo pendiente en Aloha y lo comprado aquí (§7.3). */
    conceptos?: ConceptoPedido[];
  },
): Promise<CobroDeCabana> =>
  (await apiRequest(
    `${deLaReserva(reservaId)}/pagos`,
    "POST",
    datos,
  )) as CobroDeCabana;

export const marcarSinCobro = async (
  reservaId: string,
  canal: string,
): Promise<CobroDeCabana> =>
  (await apiRequest(`${deLaReserva(reservaId)}/sin-cobro`, "POST", {
    canal,
  })) as CobroDeCabana;

export const volverAPendiente = async (
  reservaId: string,
): Promise<CobroDeCabana> =>
  (await apiRequest(
    `${deLaReserva(reservaId)}/sin-cobro`,
    "DELETE",
  )) as CobroDeCabana;

export const quitarPago = async (pagoId: number): Promise<CobroDeCabana> =>
  (await apiRequest(`${base}/pagos/${pagoId}`, "DELETE")) as CobroDeCabana;

/** Doc 26 §7.5: débito o crédito, lo único que Aloha no dice. */
export const marcarTarjeta = async (
  pagoId: number,
  medio: "debito" | "credito",
): Promise<CobroDeCabana | null> =>
  (await apiRequest(`${base}/pagos/${pagoId}/tarjeta`, "PATCH", {
    medio,
  })) as CobroDeCabana | null;

export const ponerQuienCobra = async (
  canal: string,
  quien: QuienCobra,
): Promise<CanalDeVenta[]> =>
  (await apiRequest(`${base}/canales/${encodeURIComponent(canal)}`, "PUT", {
    quien,
  })) as CanalDeVenta[];

export interface ConexionConAloha {
  /** Aloha ya autorizó la dirección de Eventia: se puede conectar. */
  disponible: boolean;
  conectado: boolean;
  por: string | null;
  desde: string | null;
  error: string | null;
}

export const getConexionConAloha = async (): Promise<ConexionConAloha> =>
  (await apiRequest(`${base}/conexion`, "GET")) as ConexionConAloha;

/** La dirección de Aloha donde la persona autoriza a Eventia. */
export const conectarConAloha = async (): Promise<{ url: string }> =>
  (await apiRequest(`${base}/conexion`, "POST", {})) as { url: string };
