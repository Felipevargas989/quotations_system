import {
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import type { TipoDeDetalle } from './contabilidad.repository';

export class DetalleDto {
  @IsIn(['resultado', 'caja', 'balance'])
  tipo: TipoDeDetalle;

  @IsString()
  @MaxLength(120)
  clave: string;

  /** Solo del resultado: el hospedaje por cabaña, el staff por cargo. */
  @IsOptional()
  @IsIn(['cabana', 'cargo'])
  por?: 'cabana' | 'cargo';
}

export class MesDePagoDto {
  @IsString()
  @MaxLength(300)
  clave: string;

  /** «2027-01», o vacío para dejarlo sin fecha. */
  @Matches(/^(20\d{2}-(0[1-9]|1[0-2]))?$/)
  mes: string;
}
