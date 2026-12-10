import { Type } from 'class-transformer';
import {
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { ReceptorDeLaFacturaDto } from '../facturas/factura.dto';
import {
  MEDIOS_DE_PAGO,
  type MedioDePago,
} from '../facturas/pago-de-la-factura';

/** «Rechazar» una solicitud de recepción (doc 19 §9.45): el motivo, si se
 *  quiere dejar (hasta 300, como la base). */
export class RechazarSolicitudDto {
  @IsOptional()
  @IsString()
  @MaxLength(300, { message: 'El motivo cabe en 300 caracteres' })
  motivo?: string | null;
}

/** §9.81: lo que quien aprueba puede cambiar al emitir una solicitud de
 *  recepción: el documento, el medio de pago, el correo y, para la
 *  factura, el receptor. Sin nada, sale tal como se pidió. */
export class AprobarSolicitudDto {
  @IsOptional()
  @IsIn([33, 39], { message: 'El documento es boleta (39) o factura (33)' })
  tipo?: 33 | 39 | null;

  @IsOptional()
  @IsIn([...MEDIOS_DE_PAGO], {
    message: 'El medio de pago es efectivo, débito, crédito o transferencia',
  })
  medio_de_pago?: MedioDePago | null;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  correo?: string | null;

  @IsOptional()
  @ValidateNested()
  @Type(() => ReceptorDeLaFacturaDto)
  receptor?: ReceptorDeLaFacturaDto | null;
}
