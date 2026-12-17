import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import {
  PaymentPlanType,
  QuotationStatus,
  RequestType,
} from '../constants/constants';
import type { QuotationItem } from '../entities/quotation.entity';

export class CreateQuotationDto {
  @IsString()
  @IsNotEmpty()
  client_id: string;

  // El catálogo de tipos es VIVO desde el 05-09 (tabla event_types):
  // un enum acá rechazaría los tipos que Felipe cree en pantalla.
  @IsString()
  @IsNotEmpty()
  @IsNotEmpty()
  event_type: string;

  @IsDateString()
  @IsNotEmpty()
  event_date: string; // <- keep as string

  // Último día del evento (opcional): null = evento de un solo día.
  @IsDateString()
  @IsOptional()
  event_end_date?: string | null;

  @IsNumber()
  @IsNotEmpty()
  @Min(1, { message: 'People count must be at least 1' })
  people_count: number;

  // Niños dentro del total de asistentes (0 = evento solo adultos).
  // people_count sigue siendo el TOTAL: adultos = people_count - niños.
  @IsNumber()
  @IsOptional()
  @Min(0)
  children_count?: number;

  // Propina opcional sobre los servicios variables, DESPUÉS del IVA
  // (no lleva IVA, va directa al equipo). null = sin propina.
  @IsNumber()
  @IsOptional()
  @Min(0)
  tip_percentage?: number | null;

  // Monto de la propina en pesos (migración 37). El porcentaje es la
  // regla con la que se llegó al número; esto es el hecho, y queda fijo.
  // Lo calcula quien cotiza (es el mismo monto que ya viene sumado dentro
  // de total_amount), por eso viaja en vez de recalcularse aquí.
  @IsNumber()
  @IsOptional()
  @Min(0)
  tip_amount?: number | null;

  // Persona de contacto del evento (texto libre; puente a la Etapa 4).
  @IsString()
  @IsOptional()
  contact_name?: string | null;

  @IsString()
  @IsOptional()
  observations: string;

  // El comentario interno (17-10-2026, migración 128): lo que el equipo
  // anota para sí, como las instrucciones para armar la cotización.
  // NUNCA sale al cliente; Observaciones es el que sí sale en el PDF.
  // El formulario público no lo lleva (CreateQuotationPublicDto lo omite).
  @IsString()
  @IsOptional()
  @MaxLength(5000)
  comentario_interno?: string | null;

  @IsNumber()
  @IsOptional()
  @Min(0, { message: 'Total amount must be non-negative' })
  total_amount?: number;

  @IsEnum(QuotationStatus)
  @IsNotEmpty()
  quotation_status: QuotationStatus;

  // Motivo al rechazar o anular (migración 61). Texto corto de una
  // lista cerrada que define el frontend; el detalle libre viaja como
  // nota al hilo de seguimiento, no acá.
  @IsString()
  @IsOptional()
  loss_reason?: string;

  @IsNumber()
  @IsOptional()
  @Min(0, { message: 'Value per person must be non-negative' })
  value_per_person?: number;

  @IsNumber()
  @IsOptional()
  @Min(0, { message: 'Fixed value must be non-negative' })
  fixed_value?: number;

  @IsEnum(RequestType)
  @IsNotEmpty()
  request_type: RequestType;

  // RETIRADA (doc 19 §9.67, 07-12-2026; migración 238). La casilla «requiere
  // factura» no decía nada: «¿está facturado?» sale de las facturas reales
  // («Por facturar»). Se ACEPTA y se BOTA aquí (queda `undefined`, que no
  // viaja a la base) porque la vitrina vieja la manda al duplicar mientras
  // el motor nuevo ya está arriba: sacarla del DTO daría 400 en ese rato.
  // Vale también para el PATCH (UpdateQuotationDto hereda esto) y el
  // formulario público. Se puede borrar cuando ninguna vitrina la mande.
  @Transform(() => undefined)
  @IsBoolean()
  @IsOptional()
  requires_invoice?: boolean;

  @IsBoolean()
  @IsOptional()
  has_contract?: boolean;

  @IsEnum(PaymentPlanType)
  @IsOptional()
  payment_plan_type?: PaymentPlanType;

  @IsNumber()
  @IsOptional()
  @Min(0, { message: 'Discount percentage must be non-negative' })
  discount_percentage?: number;

  @IsNumber()
  @IsOptional()
  @Min(0, { message: 'Discount amount must be non-negative' })
  discount_amount?: number;

  @IsNumber()
  @IsOptional()
  @Min(0, { message: 'Subtotal amount must be non-negative' })
  subtotal_amount?: number;

  /** El monto cerrado (doc 27, migración 254): lo que se cobra aunque
   *  cambien los servicios. null = quitarlo. */
  @IsNumber()
  @IsOptional()
  @Min(1, { message: 'El monto cerrado tiene que ser mayor que cero' })
  monto_cerrado?: number | null;

  @IsObject()
  @IsOptional()
  items?: QuotationItem;

  /** ORIGEN DEL LEAD (12-09): de dónde llegó quien llenó el formulario.
   *  `origen_detalle` es lo CRUDO que traía la dirección (gclid, fbclid,
   *  utm_*, referente) y viene del navegador; `origen` es la etiqueta
   *  legible y la decide el SERVIDOR en createPublic — lo que mande el
   *  navegador acá se pisa. Ver quotations/origen-del-lead.ts. */
  @IsObject()
  @IsOptional()
  origen_detalle?: Record<string, string>;

  @IsString()
  @IsOptional()
  origen?: string;
}
