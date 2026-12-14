import { API_ROUTES } from "../constants/api.routes";
import { CreatePayment } from "../types/payments.types";
import { Quotation } from "../types/quotations.types";
import { api, apiRequest } from "./api";
import { celebrarConBelia } from "../utils/celebrarConBelia";

// Get payments for a specific quotation
// Calendario de pagos Nivel A: solo fecha y nota de una cuota SIN
// dinero registrado (el backend rechaza el resto).
export const updatePaymentSchedule = async (
  paymentId: string,
  fields: { due_date?: string; notes?: string },
) => {
  try {
    const data = await apiRequest(
      `${API_ROUTES.PAYMENTS}/${paymentId}`,
      "PATCH",
      fields,
    );
    return { data, error: null as Error | null };
  } catch (error) {
    return { data: null, error: error as Error };
  }
};

export const getPaymentsByQuotationId = async (quotationId: string) => {
  const response = await apiRequest(
    `${API_ROUTES.PAYMENTS}`,
    "GET",
    undefined,
    {
      quotationId,
    },
  );
  // El motor responde { data, error }: acá se devuelve LA LISTA, ya
  // desenvuelta (caza del 06-09: la doble envoltura dejaba a TODOS los
  // consumidores preguntándole el largo a la caja y no a la lista —
  // "el plan ya existía" nunca se detectó, y el freno del guardado
  // automático de Servicios no se activaba).
  const lista = Array.isArray(response)
    ? response
    : ((response as { data?: unknown[] } | null)?.data ?? []);
  return { data: lista };
};

export const createPaymentPlan = async (
  quotationId: Quotation["id"],
  payments: CreatePayment[],
) => {
  const response = await apiRequest(`${API_ROUTES.PAYMENTS_PLAN}`, "POST", {
    quotation_id: quotationId,
    payments,
  });
  // Crear el plan deja la cotización aceptada (mapa 04): una reserva
  // confirmada, y BelIA celebra (doc 20 §8b).
  celebrarConBelia();
  return response;
};

// «Editar plan de pagos» de Post-Venta (doc 14 §Editar el plan, 28-10-2026):
// van SOLO las cuotas sin plata, en su orden; las que tienen pagos quedan.
// No cambia el estado ni manda correo.
export const editarPlanDePagos = async (
  quotationId: Quotation["id"],
  cuotas: {
    payment_type: string;
    amount: number;
    due_date: string;
    notes?: string;
  }[],
) =>
  apiRequest(`${API_ROUTES.PAYMENTS_PLAN}`, "PUT", {
    quotation_id: quotationId,
    cuotas: cuotas.map((c) => ({
      payment_type: c.payment_type,
      amount: Math.round(c.amount),
      due_date: c.due_date,
      ...(c.notes ? { notes: c.notes } : {}),
    })),
  });

// Las aceptadas, realizadas y anuladas sin ninguna cuota (28-10-2026, caso
// 703): Post-Venta las suma a su lista con el aviso «Sin plan de pagos».
// Vienen con la misma forma que el embebido `quotations` de las cuotas.
export const getEventosSinPlan = async (): Promise<unknown[]> => {
  const response = await apiRequest(
    `${API_ROUTES.PAYMENTS_EVENTOS_SIN_PLAN}`,
    "GET",
  );
  return Array.isArray(response)
    ? response
    : ((response as { data?: unknown[] } | null)?.data ?? []);
};

// LA VARITA «ORDENAR PAGOS» (doc 14 §Ordenar pagos, 10-12-2026). Proponer
// no cambia nada; aplicar manda la huella de la propuesta (409 si el plan
// cambió entretanto).
export type EstadoDelComprobante =
  | "calza"
  | "no_calza"
  | "sin_comprobante"
  | "sin_leer";

export interface PropuestaDeOrden {
  puede: boolean;
  motivo?: string;
  yaOrdenado: boolean;
  huella: string;
  total: number;
  pagos: {
    numero: number;
    medio: string | null;
    /** Lo que queda en su cuota (con tope, puede ser menos que el pago). */
    monto: number;
    fecha: string;
    comprobante: EstadoDelComprobante;
    /** El pago entero, si su cuota se queda con menos (caso 353). */
    transferencia?: number;
    /** Lo cargado, si el comprobante dice otro monto. */
    cargado?: number;
    /** Un pago que ya no cabe: la cuota donde queda. */
    enLaCuotaDe?: number;
  }[];
  saldos: {
    payment_number: number;
    amount: number;
    due_date: string;
    payment_type: string;
    status: string;
  }[];
  avisos: string[];
  /** Pagaron de más (caso 353, doc 14): lo que dicen los comprobantes
   *  contra lo que cuesta el evento; `porDecidir` lo pide «Sí, ordenar». */
  sobra?: {
    transferido: number;
    cuesta: number;
    sobra: number;
    yaReembolsado: number;
    yaAdicional: number;
    porDecidir: number;
  };
  /** Lo que falta para poder ordenar: comprobantes que no están, no se
   *  leen o no calzan con lo cargado (Felipe, 10-12-2026, caso 210). */
  pendientes?: string[];
}

export const proponerOrden = async (
  quotationId: Quotation["id"],
): Promise<PropuestaDeOrden> =>
  apiRequest(API_ROUTES.PAYMENTS_ORDENAR_PROPUESTA, "POST", {
    quotation_id: quotationId,
  }) as Promise<PropuestaDeOrden>;

/** Qué se hace con lo que sobra al ordenar (caso 353). */
export interface DecisionDelSobrante {
  monto: number;
  destino: "reembolso" | "adicional";
  devuelto?: { fecha: string; medio: string } | null;
}

export const aplicarOrden = async (
  quotationId: Quotation["id"],
  huella: string,
  sobrante?: DecisionDelSobrante | null,
): Promise<{ ordenado: boolean; yaOrdenado: boolean; cuotas: number }> =>
  apiRequest(API_ROUTES.PAYMENTS_ORDENAR, "POST", {
    quotation_id: quotationId,
    huella,
    ...(sobrante ? { sobrante } : {}),
  }) as Promise<{ ordenado: boolean; yaOrdenado: boolean; cuotas: number }>;

/** El plan acordado: la foto más antigua del plan (null si nunca se
 *  ordenó). */
export interface PlanAcordado {
  guardado_en: string;
  guardado_por: string | null;
  cuotas: {
    payment_number: number;
    payment_type: string;
    due_date: string;
    amount: number;
    notes: string | null;
  }[];
}

export const getPlanAcordado = async (
  quotationId: Quotation["id"],
): Promise<PlanAcordado | null> => {
  const r = (await apiRequest(
    API_ROUTES.PAYMENTS_PLAN_ACORDADO,
    "GET",
    undefined,
    { quotationId },
  )) as { plan: PlanAcordado | null } | null;
  return r?.plan ?? null;
};

/** BelIA lee el comprobante elegido en «Registrar pago» (doc 20 §27): monto,
 *  fecha y medio propuestos. No guarda nada. */
export interface LecturaDelComprobante {
  propuesta: {
    monto: number | null;
    fecha: string | null;
    medio: string | null;
    /** Solo en un voucher de tarjeta: el monto es el consumo sin propina. */
    voucher?: VoucherLeido;
  } | null;
  avisos: string[];
}

/** Lo que dice un voucher además del consumo (doc 20 §27.2, 11-12-2026). La
 *  propina es solo información: no es pago, sobrante ni reembolso. */
export interface VoucherLeido {
  propina: number | null;
  total: number | null;
  tarjeta: "Débito" | "Crédito" | null;
}

export const leerComprobante = async (
  archivo: File,
  quotationId: Quotation["id"],
): Promise<LecturaDelComprobante> => {
  const form = new FormData();
  form.append("file", archivo);
  const { data } = await api.request({
    url: API_ROUTES.PAYMENTS_COMPROBANTES_LEER,
    method: "POST",
    params: { quotationId },
    data: form,
    headers: { "Content-Type": undefined },
  });
  return data as LecturaDelComprobante;
};
