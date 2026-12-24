import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class ReglaDto {
  @IsString()
  @MinLength(10, { message: 'Escribe la regla completa (10 letras o más).' })
  @MaxLength(500, { message: 'La regla es muy larga (500 letras máximo).' })
  texto: string;
}

export class NuevaReglaDto extends ReglaDto {
  /** La pregunta que no supo, si nace de una. */
  @IsOptional()
  @IsInt()
  pregunta?: number;
}

export class DatoParaResponderDto extends ReglaDto {
  /** Falso: solo para esta respuesta. */
  @IsBoolean()
  guardar: boolean;
}
