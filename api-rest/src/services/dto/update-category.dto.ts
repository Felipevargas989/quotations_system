import { IsBoolean, IsInt, IsOptional, IsString } from 'class-validator';

// Rename a category and/or change its active state, order or whether it
// carries a time (lleva_horario).
export class UpdateCategoryDto {
  @IsString()
  @IsOptional()
  name?: string;

  @IsBoolean()
  @IsOptional()
  is_active?: boolean;

  @IsInt()
  @IsOptional()
  sort_order?: number;

  // Falso = sus servicios no piden hora ni salen en la Ficha de Cocina ni
  // en el resumen del día (migración 218).
  @IsBoolean()
  @IsOptional()
  lleva_horario?: boolean;
}
