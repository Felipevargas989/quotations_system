import { apiRequest } from "./api";
import type { MedioDePago } from "../constants/facturacion";

/**
 * LA CAJA DE RECEPCIÓN (doc 19 §9.43, sprint 2). Quien opera la caja la
 * abre, anota los ingresos y retiros (§9.51) y la cierra a ciegas: lo que recibe nunca trae lo
 * esperado. Quien revisa ve los cierres con lo declarado, lo esperado y la
 * diferencia por medio de pago.
 */

const base = "/facturacion/caja";

export interface RetiroDeCaja {
  id: number;
  monto: number;
  motivo: string;
  creado_en: string;
}

/** §9.51: la plata que entra (la mandan el dueño o la administradora; no
 *  es venta) o sale de la caja durante el turno. */
export type TipoDeMovimiento = "ingreso" | "retiro" | "gasto";

export interface MovimientoDeCaja extends RetiroDeCaja {
  tipo: TipoDeMovimiento;
  /** Quién lo anotó; nulo en los de antes del 16-11. */
  creado_por_nombre: string | null;
  // §9.86, opcionales: el motor de antes no los manda.
  /** Con qué entró un ingreso; retiros y gastos, siempre efectivo. */
  medio?: MedioDePago;
  /** Lo anotó quien revisa, con la caja ya cerrada. */
  despues_del_cierre?: boolean;
  /** Es el pago de un evento: solo se corrige el medio. */
  de_evento?: boolean;
  cambios?: {
    antes: {
      tipo: TipoDeMovimiento;
      monto: number;
      motivo: string;
      medio: MedioDePago;
    };
    por: string | null;
    en: string;
  }[];
}

/** §9.86: un movimiento quitado: no cuenta, se muestra tachado. */
export interface MovimientoQuitado extends MovimientoDeCaja {
  quitado_por_nombre: string | null;
  quitado_en: string;
}

/** §9.86: un pago de evento que todavía no está en ninguna caja. */
export interface PagoDeEvento {
  pago_grupo: string;
  monto: number;
  numero: number | null;
  cliente: string | null;
  creado_en: string;
  /** Como está en el evento: «Tarjeta», «Efectivo»… */
  medio_en_eventia: string | null;
  /** El que se propone; nulo si hay que elegirlo (tarjeta, cheque). */
  medio: MedioDePago | null;
}

export interface DatosDelMovimiento {
  tipo: TipoDeMovimiento;
  monto: number;
  motivo: string;
  medio: MedioDePago;
}

export interface CajaAbierta {
  id: number;
  abierta_por_nombre: string;
  abierta_en: string;
  sencillo_inicial: number;
  /** §9.51: los ingresos y retiros, por hora. Opcional: el motor de antes
   *  solo manda `retiros`. */
  movimientos?: MovimientoDeCaja[];
  retiros: RetiroDeCaja[];
  /** §9.87: los pagos de cabañas y las ventas, uno por uno y sin sumas.
   *  Nulo si no se pudieron leer. */
  entradas?: EntradaDelTurno[] | null;
}

/** §9.87: un pago de cabaña o una venta del turno. */
export interface EntradaDelTurno {
  id: string;
  clase: "cabana" | "venta";
  titulo: string;
  detalle: string | null;
  monto: number;
  medio: string | null;
  creado_en: string;
  documento:
    | "sin_pedir"
    | "solicitada"
    | "emitida"
    | "rechazada"
    | "por_confirmar"
    /** Doc 26 §7.5: un abono de una reserva que aún no llega. */
    | "al_check_in";
  folio: number | null;
  /** Doc 26 §7.5: el pago de Aloha que se marca débito o crédito. */
  tarjeta_de?: number;
}

export interface EstadoDeLaCaja {
  abierta: CajaAbierta | null;
  /** §9.49: si el cierre pide contar las pulseras. Nunca cuántas debería
   *  tener: el cierre es ciego. */
  cuenta_pulseras?: boolean;
  /** Doc 26 §7.5: lo que entró de Aloha con la caja cerrada. */
  esperando?: {
    cuantos: number;
    efectivo: number;
    tarjetas: number;
    transferencias?: number;
  };
  /** Pagos que Aloha avisó hoy y todavía no se pudieron leer. */
  sin_leer?: number;
}

/** §9.53: la apertura contra el cierre anterior de la misma caja. Nula en
 *  el primer turno de la historia. Solo la ve quien revisa. */
export interface AperturaComparada {
  /** El efectivo que declaró el cierre anterior. */
  cierre_anterior: number;
  /** Sencillo inicial − cierre anterior: negativa falta, positiva sobra. */
  diferencia: number;
}

export type EstadoDelCierre =
  | "abierta"
  | "por_revisar"
  | "observada"
  | "revisada";

/** §9.89: cómo termina la revisión. */
export type ResultadoDeLaRevision = "aprobada" | "con_diferencia" | "observada";

/** §9.89: lo que quien revisa validó sobre lo informado. */
export interface Validacion {
  medio: MedioDePago;
  /** Nulo: volvió a lo informado. */
  monto: number | null;
  motivo: string | null;
  por: string | null;
  en: string;
}

/** §9.89: una parte del pago de una cabaña. */
export interface ParteDelPago {
  medio: MedioDePago;
  monto: number;
}

export interface CierreEnLaLista {
  id: number;
  abierta_por_nombre: string;
  abierta_en: string;
  sencillo_inicial: number;
  cerrada_por_nombre: string | null;
  cerrada_en: string | null;
  revisado_por_nombre: string | null;
  revisado_en: string | null;
  estado: EstadoDelCierre;
  /** §9.89: nulo sin decidir, o revisada antes de que se aprobara. */
  resultado?: ResultadoDeLaRevision | null;
  /** §9.53: opcional, el motor de antes no la manda. */
  apertura?: AperturaComparada | null;
  /** §9.54, la cadena del efectivo, solo en efectivo: lo esperado, lo
   *  declarado y la diferencia; aparte, la diferencia sumada de débito,
   *  crédito y transferencia. Nulos con la caja abierta; opcionales, el
   *  motor de antes no los manda. */
  debia_tener?: number | null;
  cerro_con?: number | null;
  diferencia_efectivo?: number | null;
  diferencia_otros?: number | null;
  vendido: number;
  declarado: number | null;
  diferencia: number | null;
  diferencias: { medio: MedioDePago; diferencia: number }[];
  /** Doc 26 §7.5: cuántos pagos de Aloha esperan decisión. */
  por_decidir?: number;
}

export interface LineaDelCuadre {
  medio: MedioDePago;
  vendido: number;
  esperado: number;
  declarado: number | null;
  /** §9.89: lo informado o, si se corrigió, lo validado. Opcionales: el
   *  motor de antes no los manda. */
  validado?: number | null;
  validacion?: Validacion | null;
  diferencia: number | null;
  documentos: number;
  /** §9.86: los ingresos anotados con este medio (opcional). */
  ingresos?: number;
  /** Doc 26 §7: cuánto de lo vendido son pagos de cabañas. */
  cabanas?: number;
}

/** Doc 26 §6: un pago de cabaña registrado con la caja abierta. */
export interface PagoDeAlohaDelCierre {
  id: number;
  codigo: string | null;
  huesped: string | null;
  cabana: string | null;
  monto: number;
  medio: MedioDePago | "tarjeta";
  registrado_en: string;
  /** Qué se cobró (doc 26 §7.3). */
  conceptos?: { nombre: string; cantidad: number; precio: number }[] | null;
  /** §9.89: dividido en varios medios; nulo, entero con `medio`. */
  partes?: ParteDelPago[] | null;
  /** §9.89: lo que decía antes de cada corrección. */
  cambios?: {
    antes: { medio: MedioDePago | "tarjeta"; monto: number }[];
    por: string | null;
    en: string;
  }[];
}

/** Doc 26 §7.5: un pago de Aloha que llegó, o se anuló, con la caja ya
 *  cerrada. */
export interface PagoPorDecidir {
  id: number;
  codigo: string | null;
  huesped: string | null;
  cabana: string | null;
  monto: number;
  medio: MedioDePago | "tarjeta" | null;
  registrado_en: string;
  /** El día del pago según Aloha. */
  pagado_el: string | null;
  porque: "anulado" | "otro_dia" | "doble" | "caja_aprobada" | "manual_quitado";
}

export interface CierreDeCaja
  extends Omit<
    CierreEnLaLista,
    "vendido" | "declarado" | "diferencia" | "diferencias" | "por_decidir"
  > {
  por_decidir?: PagoPorDecidir[];
  comentario: string | null;
  nota_revision: string | null;
  /** §9.89: cada validación y cada decisión, de la más vieja a la última. */
  validaciones?: Validacion[];
  revisiones?: {
    resultado: string;
    nota: string | null;
    por: string | null;
    en: string;
  }[];
  /** §9.49: nulo si ese cierre no contó las pulseras. */
  pulseras?: PulserasDelCierre | null;
  cuadre: {
    lineas: LineaDelCuadre[];
    vendido: number;
    /** §9.51: opcional, el motor de antes no lo manda. */
    ingresos?: number;
    retiros: number;
    /** §9.56: opcional, el motor de antes no lo manda. */
    gastos?: number;
    esperado: number;
    declarado: number | null;
    /** §9.89: opcional, el motor de antes no lo manda. */
    validado?: number | null;
    diferencia: number | null;
    porConfirmar: number;
    /** Doc 26 §6: los pagos de cabañas registrados en Aloha (opcional,
     *  el motor de antes no lo manda). */
    aloha?: { efectivo: number; tarjetas: number; pagos: number };
    vendidoPorItem: {
      tarifario_id: number | null;
      nombre: string;
      cantidad: number;
      monto: number;
    }[];
  };
  documentos: {
    id: number;
    tipo: number;
    folio: number | null;
    estado: string;
    total: number;
    medio_de_pago: MedioDePago | null;
    emitido_en: string | null;
    /** §9.45: la solicitud de recepción que esta fila representa (la
     *  pendiente, la rechazada o la aprobada cuyo documento no salió). Su
     *  estado es «solicitud_pendiente», «solicitud_rechazada» o
     *  «solicitud_aprobada». */
    solicitud_id: number | null;
    /** Doc 26 §6: boleta de cabaña; su plata va por el pago de Aloha. */
    de_aloha?: boolean;
    // §9.90, opcionales: el motor de antes no los manda.
    /** El pago de cabaña de este cierre que boletea. */
    pago_id?: number | null;
    /** Qué se vendió: «2 × Ticket diario, Tinaja». */
    descripcion?: string;
    /** Pagada con dos medios; nulo, entera. */
    partes?: ParteDelPago[] | null;
    cambios?: {
      antes: { medio: MedioDePago | null; monto: number }[];
      por: string | null;
      en: string;
    }[];
  }[];
  /** Doc 26 §6: los pagos de cabañas registrados en Aloha en el turno. */
  pagos_de_aloha?: PagoDeAlohaDelCierre[];
  /** §9.51: opcional, el motor de antes solo manda `retiros`. */
  movimientos?: MovimientoDeCaja[];
  /** §9.86: los que se quitaron; no cuentan. */
  quitados?: MovimientoQuitado[];
  retiros: RetiroDeCaja[];
  correcciones: {
    id: number;
    documento_id: number | null;
    solicitud_id: number | null;
    medio_antes: string | null;
    medio_despues: string;
    corregido_por_nombre: string | null;
    created_at: string;
  }[];
}

/** §9.49: lo de las pulseras en un cierre (solo quien revisa). */
export interface PulserasDelCierre {
  deberian: number;
  contadas: number;
  diferencia: number;
}

export const getCaja = async (): Promise<EstadoDeLaCaja> =>
  (await apiRequest(base, "GET")) as EstadoDeLaCaja;

/** Se abre a nombre del perfil de la sesión: no se escribe quién. */
export const abrirCaja = async (datos: {
  sencillo: number;
}): Promise<EstadoDeLaCaja> =>
  (await apiRequest(`${base}/abrir`, "POST", datos)) as EstadoDeLaCaja;

export const anotarRetiro = async (datos: {
  monto: number;
  motivo: string;
}): Promise<EstadoDeLaCaja> =>
  (await apiRequest(`${base}/retiros`, "POST", datos)) as EstadoDeLaCaja;

/** §9.51: la plata que mandan el dueño o la administradora. */
export const anotarIngreso = async (datos: {
  monto: number;
  motivo: string;
}): Promise<EstadoDeLaCaja> =>
  (await apiRequest(`${base}/ingresos`, "POST", datos)) as EstadoDeLaCaja;

/** El cierre ciego: responde solo cuándo cerró. */
export const cerrarCaja = async (datos: {
  efectivo: number;
  debito: number;
  credito: number;
  transferencia: number;
  comentario?: string | null;
  /** §9.49: las pulseras que le quedan, si se cuentan. */
  pulseras?: number;
}): Promise<{ cerrada_en: string }> =>
  (await apiRequest(`${base}/cerrar`, "POST", datos)) as {
    cerrada_en: string;
  };

export const getCierres = async (): Promise<CierreEnLaLista[]> =>
  (await apiRequest(`${base}/cierres`, "GET")) as CierreEnLaLista[];

/** §9.55: lo que debería haber en la caja abierta, por medio de pago.
 *  Solo para quien revisa los cierres (la puerta pide ese permiso). */
export interface EsperadoDeLaCaja {
  abierta: {
    id: number;
    sencillo_inicial: number;
    ingresos: number;
    retiros: number;
    lineas: { medio: MedioDePago; vendido: number; esperado: number }[];
  } | null;
}

export const getEsperadoDeLaCaja = async (): Promise<EsperadoDeLaCaja> =>
  (await apiRequest(`${base}/esperado`, "GET")) as EsperadoDeLaCaja;

/** §9.56: un gasto (plata que sale para pagar algo, como un taxi). */
export const anotarGasto = async (datos: {
  monto: number;
  motivo: string;
}): Promise<EstadoDeLaCaja> =>
  (await apiRequest(`${base}/gastos`, "POST", datos)) as EstadoDeLaCaja;

/** §9.54: las tres cifras de los últimos 7 días corridos. */
export interface ResumenDeLaCadena {
  desde: string;
  /** La suma de las diferencias de efectivo de los cerrados (negativa
   *  falta, positiva sobra). */
  efectivo_que_falta: number;
  /** §9.58: las sobras de efectivo de la ventana (≥ 0); falta con el motor
   *  de antes. */
  efectivo_que_sobra?: number;
  /** La suma de las aperturas con menos que el cierre anterior (≤ 0). */
  perdido_entre_turnos: number;
  por_revisar: number;
  /** §9.57: la suma de los gastos de caja de la misma ventana (con el turno
   *  abierto). Sin el dato (el motor de antes), la tarjeta no se muestra. */
  gastos?: number;
  /** §9.57: esos gastos, del más nuevo al más viejo. */
  lista_de_gastos?: GastoDeLaSemana[];
}

/** §9.57: un gasto de caja de los últimos 7 días. */
export interface GastoDeLaSemana {
  id: number;
  turno_id: number;
  monto: number;
  motivo: string;
  creado_por_nombre: string | null;
  creado_en: string;
}

export const getResumenDeCierres = async (): Promise<ResumenDeLaCadena> =>
  (await apiRequest(`${base}/cierres/resumen`, "GET")) as ResumenDeLaCadena;

export const getCierre = async (id: number): Promise<CierreDeCaja> =>
  (await apiRequest(`${base}/cierres/${id}`, "GET")) as CierreDeCaja;

export const corregirMedio = async (
  id: number,
  documentoId: number,
  medio: MedioDePago,
  /** §9.90: con dos medios. */
  partes?: ParteDelPago[],
): Promise<CierreDeCaja> =>
  (await apiRequest(
    `${base}/cierres/${id}/documentos/${documentoId}`,
    "PATCH",
    { medio, partes },
  )) as CierreDeCaja;

/** §9.45: el medio de pago de una solicitud de recepción del turno. */
export const corregirMedioDeSolicitud = async (
  id: number,
  solicitudId: number,
  medio: MedioDePago,
  partes?: ParteDelPago[],
): Promise<CierreDeCaja> =>
  (await apiRequest(
    `${base}/cierres/${id}/solicitudes/${solicitudId}`,
    "PATCH",
    { medio, partes },
  )) as CierreDeCaja;

/** §9.86: lo que recepción no supo, anotado con la caja ya cerrada. */
export const anotarEnElCierre = async (
  id: number,
  datos: DatosDelMovimiento,
): Promise<CierreDeCaja> =>
  (await apiRequest(
    `${base}/cierres/${id}/movimientos`,
    "POST",
    datos,
  )) as CierreDeCaja;

export const corregirMovimiento = async (
  id: number,
  movimientoId: number,
  datos: DatosDelMovimiento,
): Promise<CierreDeCaja> =>
  (await apiRequest(
    `${base}/cierres/${id}/movimientos/${movimientoId}`,
    "PATCH",
    datos,
  )) as CierreDeCaja;

export const quitarMovimiento = async (
  id: number,
  movimientoId: number,
): Promise<CierreDeCaja> =>
  (await apiRequest(
    `${base}/cierres/${id}/movimientos/${movimientoId}`,
    "DELETE",
  )) as CierreDeCaja;

/** §9.86: los pagos de eventos de esos días que no están en una caja. */
export const getPagosDeEventos = async (id: number): Promise<PagoDeEvento[]> =>
  (await apiRequest(
    `${base}/cierres/${id}/pagos-de-eventos`,
    "GET",
  )) as PagoDeEvento[];

export const traerPagoDeEvento = async (
  id: number,
  datos: { pago_grupo: string; medio: MedioDePago },
): Promise<CierreDeCaja> =>
  (await apiRequest(
    `${base}/cierres/${id}/pagos-de-eventos`,
    "POST",
    datos,
  )) as CierreDeCaja;

export const revisarCierre = async (
  id: number,
  resultado: ResultadoDeLaRevision,
  nota: string | null,
): Promise<CierreDeCaja> =>
  (await apiRequest(`${base}/cierres/${id}/revisar`, "POST", {
    resultado,
    nota,
  })) as CierreDeCaja;

/** §9.89: lo validado en un medio; sin monto, vuelve a lo informado. */
export const validarMedio = async (
  id: number,
  datos: { medio: MedioDePago; monto: number | null; motivo: string | null },
): Promise<CierreDeCaja> =>
  (await apiRequest(
    `${base}/cierres/${id}/validado`,
    "PATCH",
    datos,
  )) as CierreDeCaja;

/** §9.89: con qué se pagó una cabaña, entera o dividida. */
export const corregirPagoDeCabana = async (
  id: number,
  pagoId: number,
  partes: ParteDelPago[],
): Promise<CierreDeCaja> =>
  (await apiRequest(
    `${base}/cierres/${id}/pagos-de-cabanas/${pagoId}`,
    "PATCH",
    { partes },
  )) as CierreDeCaja;

/** Doc 26 §7.5: si ese pago de Aloha cuenta en este cierre. */
export const decidirPagoDeAloha = async (
  id: number,
  pagoId: number,
  suma: boolean,
): Promise<CierreDeCaja> =>
  (await apiRequest(
    `${base}/cierres/${id}/pagos-de-cabanas/${pagoId}/decidir`,
    "POST",
    { suma },
  )) as CierreDeCaja;

/** «Lo vendido» (sprint 3): lo del tarifario del período, por ítem. */
export interface LoVendido {
  desde: string;
  hasta: string;
  /** Quienes vendieron en el período, para elegir. */
  personas: string[];
  items: {
    tarifario_id: number | null;
    nombre: string;
    unidad: string;
    cantidad: number;
    monto: number;
  }[];
  total: number;
}

export const getLoVendido = async (q: {
  desde: string;
  hasta: string;
  persona?: string | null;
}): Promise<LoVendido> => {
  const p = new URLSearchParams({ desde: q.desde, hasta: q.hasta });
  if (q.persona) p.set("persona", q.persona);
  return (await apiRequest(
    `${base}/vendido?${p.toString()}`,
    "GET",
  )) as LoVendido;
};
