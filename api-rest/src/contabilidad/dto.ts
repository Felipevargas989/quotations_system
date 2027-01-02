import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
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

/** Lo más que se lee de una vez: alcanza para descargar un año entero. */
const TOPE_DE_LIBROS = 50_000;

/** De un mes a otro, los dos enteros. */
class MesesDto {
  @Matches(/^20\d{2}-(0[1-9]|1[0-2])$/)
  desde: string;

  @Matches(/^20\d{2}-(0[1-9]|1[0-2])$/)
  hasta: string;
}

export class AperturaDto {
  /** El año que se abre. */
  @Type(() => Number)
  @IsInt()
  @Min(2027)
  @Max(2099)
  anio: number;
}

export class CerrarMesDto {
  /** «2026-12» */
  @Matches(/^20\d{2}-(0[1-9]|1[0-2])$/)
  mes: string;

  /** Falso lo abre de nuevo. */
  @IsBoolean()
  cerrar: boolean;
}

export class Balance8Dto extends MesesDto {
  /** «no» deja fuera las provisiones (los asientos de devengo). */
  @IsIn(['si', 'no'])
  provisiones: 'si' | 'no';
}

export class LibroDiarioDto extends MesesDto {
  /** Un RUT, un nombre, el número del asiento o de la factura. */
  @IsOptional()
  @IsString()
  @MaxLength(120)
  busca?: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(TOPE_DE_LIBROS)
  limite: number;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  salto: number;
}

export class LibroMayorDto extends LibroDiarioDto {
  @IsString()
  @MaxLength(20)
  cuenta: string;
}
