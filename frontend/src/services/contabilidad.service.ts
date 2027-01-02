import { API_ROUTES } from "../constants/api.routes";
import { api, apiRequest } from "./api";

// Contabilidad y caja (doc 29): el motor entrega las tablas armadas, con un
// valor por mes en el orden de `meses`.

export type TipoDeDetalle = "resultado" | "caja" | "balance";

export type Fila = {
  clave: string;
  nombre: string;
  valores: number[];
  /** Una línea del negocio trae sus cuentas adentro (doc 29 §3.4). */
  filas?: Fila[];
  /** Se abre por cabaña o por cargo, en vez de por nombre. */
  por?: "cabana" | "cargo";
  /** Ya no se abre más. */
  cerrada?: boolean;
  nota?: string;
};
export type Grupo = Fila & { esTotal?: boolean; filas: Fila[] };

/** Lo por cobrar y lo por pagar al calcular el forecast (doc 29 §3.2). */
export type CuentasDeHoy = {
  porCobrar: {
    id: string;
    numero: number;
    cliente: string;
    monto: number;
    vence: string;
    factura: "pendiente" | "parcial" | "facturado" | null;
  }[];
  /** `mes` vacío: sin fecha, no entra a la caja. */
  porPagar: { clave: string; nombre: string; monto: number; mes: string }[];
  provisiones: { nombre: string; monto: number }[];
};

export type PanelDeContabilidad = {
  meses: string[];
  mesEnCurso: string | null;
  /** Ya pasaron, siguen abiertos y suman ventas por facturar (§3.8). */
  porCerrar: string[];
  carga: { origen: string; asientos: number; hechaEn: string } | null;
  /** Cuándo se calculó el forecast; nulo si viene en el archivo. */
  forecastEn?: string | null;
  cuentas?: CuentasDeHoy | null;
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
  /** El tipo de cabaña, cuando la línea va dentro de otra. */
  dentro?: string;
  mes: string;
  monto: number;
  proyectado: boolean;
};

export const getPanelDeContabilidad = (): Promise<PanelDeContabilidad> =>
  apiRequest(`${API_ROUTES.CONTABILIDAD}/panel`, "GET");

export const getDetalleDeContabilidad = (
  tipo: TipoDeDetalle,
  clave: string,
  por?: Fila["por"],
): Promise<LineaDelDetalle[]> =>
  apiRequest(`${API_ROUTES.CONTABILIDAD}/detalle`, "GET", undefined, {
    tipo,
    clave,
    ...(por ? { por } : {}),
  });

/** Cuándo se le paga a un proveedor; `mes` vacío lo deja sin fecha. */
export const cambiarMesDePago = (pago: {
  clave: string;
  mes: string;
}): Promise<{ ok: true }> =>
  apiRequest(`${API_ROUTES.CONTABILIDAD}/pagos`, "PATCH", pago);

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

// El Libro Mayor y el Libro Diario (doc 29 §3.6).

type Asiento = {
  asiento: string;
  numero: number | null;
  fecha: string;
  tipo: string;
  glosa: string;
  contraparte: string | null;
  /** Solo el número, sin dígito verificador. */
  rut: string | null;
};
export type MovimientoDelMayor = Asiento & {
  debe: number;
  haber: number;
  acumulado: number;
};
export type AsientoCompleto = Asiento & {
  lineas: { codigo: string; cuenta: string; debe: number; haber: number }[];
};
export type LibroMayor = {
  cuenta: { codigo: string; nombre: string };
  /** Lo que traía la cuenta antes del período. */
  anterior: number;
  debe: number;
  haber: number;
  cierre: number;
  total: number;
  /** Lo que el banco ya movió y todavía no tiene asiento. */
  sinAsiento: { cuantos: number; monto: number };
  filas: MovimientoDelMayor[];
};
export type LibroDiario = {
  total: number;
  debe: number;
  haber: number;
  asientos: AsientoCompleto[];
};
export type PedidoDeLibro = {
  desde: string;
  hasta: string;
  busca: string;
  limite: number;
  salto: number;
};

export const getCuentas = (): Promise<
  { codigo: string; nombre: string; clase: string }[]
> => apiRequest(`${API_ROUTES.CONTABILIDAD}/cuentas`, "GET");

export const getLibroMayor = (
  cuenta: string,
  pedido: PedidoDeLibro,
): Promise<LibroMayor> =>
  apiRequest(`${API_ROUTES.CONTABILIDAD}/mayor`, "GET", undefined, {
    cuenta,
    ...pedido,
  });

export const getLibroDiario = (pedido: PedidoDeLibro): Promise<LibroDiario> =>
  apiRequest(`${API_ROUTES.CONTABILIDAD}/diario`, "GET", undefined, pedido);

export const getAsiento = (id: string): Promise<AsientoCompleto> =>
  apiRequest(`${API_ROUTES.CONTABILIDAD}/asientos/${id}`, "GET");

export type CuentaMovida = {
  codigo: string;
  nombre: string;
  clase: string;
  debe: number;
  haber: number;
};
/** El Balance de 8 Columnas (doc 29 §3.7): lo movido en cada cuenta. */
export type Balance8 = {
  cuentas: CuentaMovida[];
  /** El saldo de los bancos, con y sin lo que falta anotar. */
  banco: number;
  contable: number;
};

export const getBalance8 = (pedido: {
  desde: string;
  hasta: string;
  provisiones: "si" | "no";
}): Promise<Balance8> =>
  apiRequest(`${API_ROUTES.CONTABILIDAD}/balance8`, "GET", undefined, pedido);

/** Cierre y Apertura por mes (doc 29 §3.8). */
export type Cierres = {
  cerrados: string[];
  /** Del último cambio al primero; `cerro` falso es que lo abrió. */
  historial: {
    id: number;
    mes: string;
    cerro: boolean;
    por: string;
    en: string;
  }[];
  /** Lo que la última carga traía distinto en un mes cerrado. */
  distintos: { mes: string; cuantos: number }[];
};

export const getCierres = (): Promise<Cierres> =>
  apiRequest(`${API_ROUTES.CONTABILIDAD}/cierres`, "GET");

export const cerrarMes = (cambio: {
  mes: string;
  cerrar: boolean;
}): Promise<Cierres> =>
  apiRequest(`${API_ROUTES.CONTABILIDAD}/cierres`, "POST", cambio);

/** El asiento de apertura de un año (doc 29 §3.9). */
export type Apertura = {
  anio: number;
  lineas: {
    codigo: string;
    cuenta: string;
    /** Por qué una cuenta sale en más de una línea. */
    detalle: string;
    debe: number;
    haber: number;
  }[];
  /** Los doce meses del año anterior están cerrados. */
  cerrado: boolean;
  /** `alDia` falso: los libros cambiaron después de guardarlo. */
  guardado: { asiento: string; en: string; alDia: boolean } | null;
};

export const getApertura = (anio: number): Promise<Apertura> =>
  apiRequest(`${API_ROUTES.CONTABILIDAD}/apertura`, "GET", undefined, { anio });

/** Guarda los saldos de ahora; si ya había una, la reemplaza. */
export const guardarApertura = (anio: number): Promise<Apertura> =>
  apiRequest(`${API_ROUTES.CONTABILIDAD}/apertura`, "POST", { anio });

export const quitarApertura = (anio: number): Promise<Apertura> =>
  apiRequest(`${API_ROUTES.CONTABILIDAD}/apertura`, "DELETE", undefined, {
    anio,
  });

/** El plan de cuentas entero de Clay (doc 29 §3.10). */
export type CuentaDelPlan = {
  codigo: string;
  nombre: string;
  /** De 1 (Activo) a 4 (la cuenta que se usa). */
  nivel: number;
  clasificacion: string | null;
  puente: boolean;
  /** Cómo se llama en Eventia, si los libros la usan. */
  enEventia: string | null;
};

export const getPlanDeCuentas = (): Promise<CuentaDelPlan[]> =>
  apiRequest(`${API_ROUTES.CONTABILIDAD}/plan`, "GET");
