import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  ValidateNested,
} from 'class-validator';
import type { EstadoDelTurno } from './turnos';

const DIA = /^\d{4}-\d{2}-\d{2}$/;

export class RangoDeTurnosDto {
  @Matches(DIA, { message: 'El día va como 2026-12-13' })
  desde: string;

  @Matches(DIA, { message: 'El día va como 2026-12-13' })
  hasta: string;

  /** Solo esta persona: la ficha. Sin ella, todos: la planificación. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  persona?: number;
}

/** El código viaja en el cuerpo y no en la dirección: así no queda escrito
 *  en el registro de peticiones del servidor. */
export class VerTurnosDto {
  @IsString()
  codigo: string;
}

/** «Mis pagos» (doc 10 §27.1): los 4 últimos números del RUT, sin el dígito
 *  verificador. El mensaje no repite lo que se escribió. */
export class VerPagosDto extends VerTurnosDto {
  @Matches(/^\d{4}$/, { message: 'Son 4 números' })
  clave: string;
}

/** Una respuesta: cuál jornada, la firma de lo que la persona tenía en
 *  pantalla, y sí, no o «pendiente». NO lleva horario ni monto, a propósito: el motor
 *  rechaza cualquier otro campo. */
export class RespuestaDeTurnoDto {
  @IsInt()
  turno: number;

  @IsString()
  firma: string;

  /** «pendiente» es tocar «Cambiar» en un «no puedo»: esa respuesta se
   *  borra. Lo confirmado no se cambia desde el link (§27.3). */
  @IsIn(['si', 'no', 'pendiente'])
  respuesta: EstadoDelTurno;
}

export class ResponderTurnosDto extends VerTurnosDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => RespuestaDeTurnoDto)
  respuestas: RespuestaDeTurnoDto[];
}
