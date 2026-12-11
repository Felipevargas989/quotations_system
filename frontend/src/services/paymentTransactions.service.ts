import { API_ROUTES } from "../constants/api.routes";
import { Client } from "../types/clients.types";
import { Refund } from "../types/refunds.types";
import { apiRequest } from "./api";
import { celebrarConBelia } from "../utils/celebrarConBelia";
import type { DecisionDelSobrante, PropuestaDeOrden } from "./payments.service";

// TODO: Move this to the types folder
export interface PaymentTransaction {
  id: number;
  payment_id: string;
  quotation_id: string;
  amount: number;
  payment_method: string;
  transaction_date: string;
  reference_number?: string;
  notes?: string;
  created_by?: string | null;
  /** El nombre de quien lo registró (10-12-2026); vacío en lo anterior. */
  registrado_por?: string | null;
  created_at: string;
  receipt_photo_url?: string;
  /** Las piezas de un mismo pago repartido en varias cuotas comparten
   *  grupo (migración 118, cuotas que se llenan). */
  pago_grupo?: string;
}

// TODO: Move this to the types folder
export interface PaymentWithTransactions {
  id: string;
  quotation_id: string;
  payment_number: number;
  amount: number;
  due_date: string;
  paid_date: string | null;
  status: string;
  payment_type: string;
  notes: string | null;
  created_at: string;
  updated_at: string;
  payment_method: string | null;
  // Calculated fields (not stored in database)
  paid_amount: number; // Calculated from payment_transactions
  payment_count: number; // Number of transactions
  last_payment_date: string | null; // Date of last transaction
  transactions: PaymentTransaction[];
  quotations: {
    quotation_number: number;
    total_amount: number;
    has_contract: boolean;
    // Mandante real de la cotización, con su enlace secreto del
    // portal (migración 48).
    mandante?: { name?: string; portal_token?: string | null } | null;
    clients: Pick<Client, "name">;
  };
  refunds: Refund[];
}

export const getPaymentsWithTransactions = async (): Promise<{
  data: PaymentWithTransactions[];
}> => {
  const response = await apiRequest(
    `${API_ROUTES.PAYMENTS_TRANSACTIONS}`,
    "GET",
  );
  return { data: response };
};

// Registro de pago con "derrame": el backend reparte el monto en cascada por
// las cuotas pendientes (de la más próxima hacia adelante) y envía UN correo.
export interface OverflowPaymentResult {
  total: number;
  distribution: {
    payment_id: string;
    payment_number: number;
    amount: number;
    fully_paid: boolean;
  }[];
}

export const createOverflowPayment = async (payload: {
  quotation_id: string;
  amount: number;
  payment_method: string;
  transaction_date: string;
  notes?: string;
  receipt_photo_url?: string;
  /** Qué se hace con lo que pasa del total (caso 353, sprint 2). */
  sobrante?: DecisionDelSobrante | null;
}): Promise<{ data: OverflowPaymentResult }> => {
  try {
    const { sobrante, ...pago } = payload;
    const response = await apiRequest(
      `${API_ROUTES.PAYMENTS_TRANSACTIONS_OVERFLOW}`,
      "POST",
      sobrante ? { ...pago, sobrante } : pago,
    );
    // Un abono registrado: BelIA celebra (doc 20 §8b).
    celebrarConBelia();
    return { data: response };
  } catch (error) {
    console.error("Error creating overflow payment:", error);
    throw error;
  }
};

/**
 * «Registrar pago»: cuánto sobraría con este monto (doc 14, caso 353,
 * sprint 2). No cambia nada; `porDecidir` es lo que falta decidir.
 */
export const sobranteDelRegistro = async (
  quotationId: string,
  amount: number,
): Promise<NonNullable<PropuestaDeOrden["sobra"]>> =>
  apiRequest(API_ROUTES.PAYMENTS_TRANSACTIONS_SOBRANTE, "POST", {
    quotation_id: quotationId,
    amount,
  });

/**
 * Lo cobrado como adicional, por evento (doc 14 «Pagaron de más», puntos 9
 * y 10): es parte del precio del evento. Si falla, el error sube como el de
 * los pagos (revisión del 11-12-2026, mejora 4): sin el adicional la lista
 * mostraría saldos falsos, así que no se devuelve {} en silencio.
 */
export const getAdicionalesPorEvento = async (): Promise<
  Record<string, number>
> => {
  const data = await apiRequest(API_ROUTES.PAYMENTS_ADICIONALES_MAP, "GET");
  return (data || {}) as Record<string, number>;
};

export const deletePaymentTransaction = async (transactionId: number) => {
  try {
    const { error } = await apiRequest(
      `${API_ROUTES.PAYMENTS_TRANSACTIONS}/${transactionId}`,
      "DELETE",
    );

    if (error) throw error;
    return { success: true };
  } catch (error) {
    console.error("Error deleting payment transaction:", error);
    throw error;
  }
};

export const updatePaymentTransaction = async (
  transactionId: number,
  updates: {
    amount: number;
    payment_method: string;
    transaction_date: string;
    notes?: string;
    receipt_photo_url?: string;
    /** Si el monto sube y pasa el saldo: qué se hace con lo que sobra. */
    sobrante?: DecisionDelSobrante | null;
  },
) => {
  const response = await apiRequest(
    `${API_ROUTES.PAYMENTS_TRANSACTIONS}/${transactionId}`,
    "PATCH",
    updates,
  );
  return { data: response };
};
