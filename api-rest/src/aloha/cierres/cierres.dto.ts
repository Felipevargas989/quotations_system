import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsString,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

class CantidadDeCabanas {
  @IsString()
  unit_id: string;

  @IsInt()
  @Min(0)
  @Max(30)
  cantidad: number;
}

/** Cerrar cabañas en Aloha (doc 26 §5.4): las noches y cuántas de cada
 *  tipo. */
export class CerrarCabanasDto {
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  llegada: string;

  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  salida: string;

  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => CantidadDeCabanas)
  cantidades: CantidadDeCabanas[];
}
