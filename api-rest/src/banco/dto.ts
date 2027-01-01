import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

/** Lo que una persona puede decir de un movimiento. */
export const CLASES = [
  'factura',
  'sin_factura',
  'persona',
  'cliente',
  'retiro',
  'traspaso',
  'diferencia',
] as const;

export class CruzarDto {
  @IsInt()
  movimiento: number;

  @IsIn(CLASES)
  clase: (typeof CLASES)[number];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(40)
  @IsInt({ each: true })
  facturas?: number[];

  @IsOptional()
  @IsString()
  @MaxLength(200)
  detalle?: string;
}

export class MesDto {
  @Matches(/^20\d{2}-(0[1-9]|1[0-2])$/, { message: 'El mes va como AAAA-MM' })
  mes: string;
}

export class EsperarDto {
  @IsBoolean()
  en_espera: boolean;
}
