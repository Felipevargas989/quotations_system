import { IsOptional, IsString, MaxLength } from 'class-validator';

// «Revisado, sale igual» (doc 13 §«La revisión de lo que lleva»): por qué
// la cotización sale con lo que marcó la revisión antes del envío. Queda
// en la bitácora con el nombre de quien lo decidió.
export class SaleIgualDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  sale_igual?: string;
}
