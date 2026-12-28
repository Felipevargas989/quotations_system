import { IsIn, IsString, MaxLength } from 'class-validator';
import type { TipoDeDetalle } from './contabilidad.repository';

export class DetalleDto {
  @IsIn(['resultado', 'caja', 'balance'])
  tipo: TipoDeDetalle;

  @IsString()
  @MaxLength(120)
  clave: string;
}
