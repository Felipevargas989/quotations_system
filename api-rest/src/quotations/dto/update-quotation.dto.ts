import { PartialType } from '@nestjs/mapped-types';
import { IsBoolean, IsInt, IsOptional, Min } from 'class-validator';
import { CreateQuotationDto } from './create-quotation.dto';

export class UpdateQuotationDto extends PartialType(CreateQuotationDto) {
  /**
   * Al ANULAR un evento con abonos, cuánto se devuelve (20-10-2026,
   * utils/reembolso-al-anular.ts). Viene solo si en la pregunta dijeron
   * que sí: nace un reembolso PENDIENTE por ese monto. No es columna de la
   * cotización: el servicio lo saca antes de guardar.
   */
  @IsOptional()
  @IsInt()
  @Min(1)
  reembolso_al_anular?: number;

  /** El recinto es solo de este evento (migración 282): cierra el día al
   *  público. Solo aquí y no al crear, que también es del formulario
   *  público. */
  @IsOptional()
  @IsBoolean()
  exclusividad?: boolean;

  /** Al prender la exclusividad con una estadía aceptada esos días: ya
   *  contestaron que pueden ir juntas (doc 28 §82). No es columna: el
   *  controller lo saca antes de guardar. */
  @IsOptional()
  @IsBoolean()
  exclusividad_con_estadias?: boolean;
}
