import { Client } from "./clients.types";

export enum QuotationRequestType {
  REQUERIMIENTO = "requerimiento",
  COTIZACION = "cotizacion",
}

export enum QuotationStatus {
  SOLICITADA = "solicitada",
  ENVIADA = "enviada",
  EN_NEGOCIACION = "en_negociacion",
  ACEPTADA = "aceptada",
  RECHAZADA = "rechazada",
  // Evento aceptado que se anula: sale de Post-Venta, Compras y mobiliario,
  // pero conserva su historia de pagos y comprobantes.
  CANCELADA = "cancelada",
  // Evento que ya ocurrió: sigue en Post-Venta (cobranza pendiente) pero
  // sale de Compras/mobiliario. Al marcarse se envía la encuesta.
  REALIZADA = "realizada",
}

export enum PaymentPlanType {
  CONTADO = "contado",
  DEFAULT = "default",
  THREE_PAYMENTS = "three_payments",
  CUSTOM = "custom",
}

export type BaseService = {
  codigo: string;
  nombre: string;
  precio: number;
  quantity: number;
  categoria: string;
};

export type FixedService = BaseService & {
  max_precio: number;
  min_precio: number;
  tipo_calculo: string;
  precio_por_persona: number;
};

export type VariableService = {
  category: string;
  items: BaseService[];
};

export type QuotationItem = {
  fixed_services: FixedService[];
  variable_services: VariableService[];
};

// Define enums to define the quotation event type
export enum EventType {
  ALMUERZO_O_CENA = "Almuerzo o Cena",
  PASEO_DE_CURSO = "Paseo de Curso",
  USO_SALONES = "Uso salones",
  ESTADIA_Y_ALIMENTACION = "Estadía y Alimentación",
  PASEO_FIN_DE_ANIO = "Paseo fin de año",
  CELEBRACIONES = "Celebraciones",
  MATRIMONIOS = "Matrimonios",
  GRADUACION = "Graduación",
}

export interface Quotation {
  id: string;
  quotation_number: number;
  user_id: string;
  total_amount: number;
  people_count: number;
  quotation_status: QuotationStatus;
  observations?: string;
  // Notas internas del equipo (migración 128, 17-10-2026): nunca salen al
  // cliente. Sin sesión de la empresa, el motor la entrega sin este campo.
  comentario_interno?: string | null;
  // Aceptada antes de que la empresa tuviera condiciones de la reserva: su
  // hoja sale sin ellas (migración 252).
  sin_condiciones?: boolean;
  // Si es lo postulado en una licitación (decisión 35 del doc 17, 19-10):
  // de solo lectura en el cotizador. Solo llega a su empresa.
  de_licitacion?: { id: number; codigo: string } | null;
  created_at: Date;
  client_id: string;
  event_type: EventType;
  event_date: Date;
  // Último día del evento (null/ausente = un solo día).
  event_end_date?: Date | null;
  // Niños dentro del total (people_count = adultos + niños; 0 = solo adultos).
  children_count?: number;
  // Propina % sobre variables, DESPUÉS del IVA (null/ausente = sin propina).
  tip_percentage?: number | null;
  // Monto de la propina en pesos (migración 37). El porcentaje es la
  // regla; esto es el hecho, y queda fijo. Ver utils/quotationMoney.
  tip_amount?: number | null;
  // Persona de contacto del evento (texto libre; puente a Etapa 4).
  contact_name?: string | null;
  // Cuándo se envió al cliente (migración 51; alimenta el semáforo de
  // seguimiento y los correos automáticos de día 7/14).
  sent_at?: string | null;
  // Motivo al rechazar o anular (migración 61): alimenta el cuadro
  // "Por qué perdimos" del Dashboard.
  loss_reason?: string | null;
  // Intento de recontacto desde la cosecha del mes (migración 62):
  // cuándo se trató de llamar y quién lo anotó. NULL = nunca se intentó.
  recontacted_at?: string | null;
  recontacted_by?: string | null;
  // La palabra final sobre la fila de la cosecha (migración 63):
  // revendido | en_gestion | no_ha_vuelto | no_se_repite | descartado.
  // NULL = manda la sugerencia automática.
  harvest_status?: string | null;
  value_per_person: number;
  fixed_value: number;
  request_type: QuotationRequestType;
  updated_at: Date;
  has_contract: boolean;
  payment_plan_type: PaymentPlanType;
  discount_percentage: number;
  discount_amount: number;
  subtotal_amount: number;
  // Lo que se cobra aunque cambien los servicios (doc 27, migración 254).
  monto_cerrado?: number | null;
  // El recinto es solo de este evento (doc 28 §82, migración 282).
  exclusividad?: boolean;
  items: QuotationItem;
  company_id: number;
  // Lo que recepción ve de una cotización que no es de particulares (doc
  // 21): lo del calendario, sin plata ni ítems; las categorías vienen
  // aparte.
  solo_agenda?: boolean;
  categorias?: string[];
}

export interface QuotationFormData
  extends Pick<
    Quotation,
    | "client_id"
    | "event_type"
    | "people_count"
    | "observations"
    | "request_type"
    | "quotation_status"
    | "subtotal_amount"
    | "discount_percentage"
    | "discount_amount"
    | "monto_cerrado"
    | "total_amount"
    | "value_per_person"
    | "fixed_value"
    | "items"
  > {
  has_contract?: Quotation["has_contract"];
  // En el formulario las fechas viajan como string yyyy-mm-dd (así las
  // entrega <input type="date">); el backend las convierte a UTC.
  // Antes decía Date y era mentira — Fase 2 Bloque C.
  event_date: string | undefined;
  // null = evento de un día.
  event_end_date?: string | null;
  // Cotizador 2.0: niños dentro del total y propina opcional post-IVA.
  children_count?: number;
  tip_percentage?: number | null;
  // El monto de la propina viaja junto al %: es el que ya está sumado
  // dentro de total_amount, y se guarda tal cual (migración 37).
  tip_amount?: number | null;
  contact_name?: string | null;
  // undefined = la cotización llegó sin el campo: no se edita ni se envía
  // (utils/comentarioInterno.ts), para no pisar lo guardado.
  comentario_interno?: string | null;
}

export type QuotationPublicFormData = Pick<
  Client,
  "name" | "email" | "phone" | "client_type"
> &
  Pick<Quotation, "event_type" | "people_count" | "observations"> & {
    /** Empresa o institución (05-09): nombra al CLIENTE; "tus datos"
     *  quedan como persona de contacto. Solo tipos no-particulares. */
    company_name?: string;
    // string yyyy-mm-dd, igual que en el formulario interno.
    event_date: string;
    children_count?: number;
    /** ORIGEN DEL LEAD (migración 110): lo crudo que traía la dirección
     *  al aterrizar (gclid, fbclid, utm_*, referente). El motor decide
     *  qué guarda de esto y con qué etiqueta legible. */
    origen_detalle?: Record<string, string>;
  };

// Lo que viaja al backend al CREAR una cotización autenticada: un
// requerimiento va sin montos (el backend los deja en 0); el cotizador
// va completo. Por eso lo obligatorio es solo el esqueleto del evento.
export type QuotationCreateData = Partial<QuotationFormData> &
  Pick<
    QuotationFormData,
    | "client_id"
    | "event_type"
    | "people_count"
    | "request_type"
    | "quotation_status"
  >;

export interface QuotationFormDataUpdate extends Partial<QuotationFormData> {}

export interface QuotationWithClient extends Quotation {
  clients: Client;
  // Mandante vinculado (migración 48/50) — la lista lo trae para que
  // el buscador encuentre por persona.
  mandante?: { name: string } | null;
}
