import { IsBoolean, IsIn, IsInt, Min } from 'class-validator';
import { UserRole } from 'src/users/entities/user.entity';
import { CARGOS } from '../permisos';

// Un interruptor del bloque «Canales» (doc 28 §14).
export class CambiarCanalDto {
  @IsIn(CARGOS)
  cargo: UserRole;

  @IsInt()
  @Min(1)
  canal: number;

  @IsBoolean()
  prendido: boolean;
}
