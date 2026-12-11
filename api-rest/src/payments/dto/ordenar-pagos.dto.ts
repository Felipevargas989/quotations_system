import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Min,
  ValidateNested,
} from 'class-validator';

// La varita «Ordenar pagos» (doc 14 §Ordenar pagos, 10-12-2026).
export class ProponerOrdenDto {
  @IsUUID()
  quotation_id: string;
}

/** «¿Ya se le devolvió?» Sí: cuándo y cómo (caso 353). */
export class DevolucionDto {
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Fecha inválida' })
  fecha: string;

  @IsString()
  @IsNotEmpty()
  medio: string;
}

/** Qué se hace con lo que sobra (caso 353). */
export class SobranteDto {
  @IsInt()
  @Min(1)
  monto: number;

  @IsIn(['reembolso', 'adicional'])
  destino: 'reembolso' | 'adicional';

  @IsOptional()
  @ValidateNested()
  @Type(() => DevolucionDto)
  devuelto?: DevolucionDto | null;
}

export class AplicarOrdenDto {
  @IsUUID()
  quotation_id: string;

  /** La huella que devolvió la propuesta: si el plan cambió, 409. */
  @IsString()
  @IsNotEmpty()
  @Matches(/^[0-9a-f]{32}$/, { message: 'Huella inválida' })
  huella: string;

  /** Solo si la propuesta trae plata por decidir. */
  @IsOptional()
  @ValidateNested()
  @Type(() => SobranteDto)
  sobrante?: SobranteDto | null;
}
