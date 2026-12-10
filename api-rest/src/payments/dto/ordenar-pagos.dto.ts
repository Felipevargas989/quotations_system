import { IsNotEmpty, IsString, IsUUID, Matches } from 'class-validator';

// La varita «Ordenar pagos» (doc 14 §Ordenar pagos, 10-12-2026).
export class ProponerOrdenDto {
  @IsUUID()
  quotation_id: string;
}

export class AplicarOrdenDto {
  @IsUUID()
  quotation_id: string;

  /** La huella que devolvió la propuesta: si el plan cambió, 409. */
  @IsString()
  @IsNotEmpty()
  @Matches(/^[0-9a-f]{32}$/, { message: 'Huella inválida' })
  huella: string;
}
