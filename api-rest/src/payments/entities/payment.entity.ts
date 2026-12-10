import { Quotation } from 'src/quotations/entities/quotation.entity';

export class Payment {
  id: string;
  quotation_id: string;
  payment_number: number;
  amount: number;
  due_date: Date;
  // TODO: check if necessary now bcs the payment_transactino contains that info
  paid_date?: Date;
  // TODO: add status enum
  status: string;
  // TODO: add payment_type enum
  // TODO: check if necessary now bcs the payment_transactino contains that info
  payment_type?: string;
  notes?: string;
  created_at: Date;
  updated_at: Date;
  // TODO: add payment_method enum
  // TODO: check if necessary now bcs the payment_transactino contains that info
  payment_method?: string;
}
export class PaymentTransaction {
  id: number;
  payment_id: Payment['id'];
  quotation_id: Quotation['id'];
  amount: number;
  payment_method: string;
  transaction_date: string;
  notes?: string;
  /** Quién registró el pago: el usuario de la sesión (`auth.users`).
   *  Vacío en lo anterior al 10-12-2026 y en lo que no registra una
   *  persona. */
  created_by?: string | null;
  created_at: Date;
  receipt_photo_url?: string;
  /** Las piezas de un mismo pago repartido en cuotas comparten este
   *  grupo (migración 118, cuotas que se llenan). */
  pago_grupo?: string;
}
