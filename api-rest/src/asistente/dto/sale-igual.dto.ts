import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

// «Revisado, sale igual» en una tarjeta de envío frenada por la revisión
// antes del envío (doc 13; doc 20 §19): por qué sale con lo que marcó.
export class SaleIgualDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  motivo: string;
}
