import { IsOptional, IsString, MaxLength, ValidateIf } from 'class-validator';

/** Tarea AM y Tarea PM de una persona un día (doc 10 §21). Las dos van
 *  siempre juntas: lo que no viene queda vacío. */
export class TareasDeLaPersonaDto {
  @IsOptional()
  @ValidateIf((_o, v) => v !== null)
  @IsString()
  @MaxLength(500)
  tareas_am?: string | null;

  @IsOptional()
  @ValidateIf((_o, v) => v !== null)
  @IsString()
  @MaxLength(500)
  tareas_pm?: string | null;
}

export class TareasGeneralesDto {
  @IsOptional()
  @ValidateIf((_o, v) => v !== null)
  @IsString()
  @MaxLength(4000)
  texto?: string | null;
}
