import { Type } from 'class-transformer';
import {
  IsEmail,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { ReceptorDeLaFacturaDto } from '../facturas/factura.dto';
import {
  MEDIOS_DE_PAGO,
  type MedioDePago,
} from '../facturas/pago-de-la-factura';

/** Doc 26 §4.1 (Felipe, 01-12-2026): «Emitir DTE», boleta o factura. */
export const DTE_DE_ALOHA = ['boleta', 'factura'] as const;
export type DteDeAloha = (typeof DTE_DE_ALOHA)[number];

/** El DTE de una reserva de Aloha (doc 26 §4): el monto sale de Aloha;
 *  recepción pone con qué pagó el huésped y a qué correo va. La factura
 *  pide además los datos del receptor, que Aloha no tiene. */
export class BoletaDeAlohaDto {
  // §9.45: el correo es obligatorio, el DTE se manda al huésped.
  @IsNotEmpty({ message: 'Falta el correo para enviarle el documento' })
  @IsEmail({}, { message: 'Ese correo no es válido' })
  @MaxLength(200)
  correo: string;

  // §9.43: con qué pagó el huésped, para cuadrar la caja de recepción.
  @IsIn([...MEDIOS_DE_PAGO], {
    message:
      'Falta el medio de pago: efectivo, débito, crédito o transferencia',
  })
  medio_de_pago: MedioDePago;

  // Sin decir, boleta (como antes del 01-12).
  @IsOptional()
  @IsIn([...DTE_DE_ALOHA], { message: 'Va boleta o factura' })
  tipo?: DteDeAloha;

  // Solo la factura: RUT, razón social, giro, dirección y comuna.
  @IsOptional()
  @ValidateNested()
  @Type(() => ReceptorDeLaFacturaDto)
  receptor?: ReceptorDeLaFacturaDto;

  // Doc 26 §4.3: los pesos cobrados, solo si la reserva está en otra
  // moneda. En una reserva en pesos se ignora: el monto es el de Aloha.
  @IsOptional()
  @IsInt({ message: 'El monto cobrado va en pesos enteros' })
  @Min(1, { message: 'Falta el monto cobrado en pesos' })
  @Max(100_000_000)
  monto?: number;
}

/** «Ya está facturado» (doc 26 §4.2): los pesos, como arriba. */
export class YaBoleteadaDto {
  @IsOptional()
  @IsInt({ message: 'El monto cobrado va en pesos enteros' })
  @Min(1, { message: 'Falta el monto cobrado en pesos' })
  @Max(100_000_000)
  monto?: number;
}
