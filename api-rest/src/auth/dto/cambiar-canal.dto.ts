import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsUUID,
  Min,
  ValidateIf,
} from 'class-validator';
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

// Privado para esas personas; con `null`, vuelve a mandar el cargo.
export class CanalPrivadoDto {
  @ValidateIf((o: CanalPrivadoDto) => o.personas !== null)
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ArrayUnique()
  @IsUUID('all', { each: true })
  personas: string[] | null;
}
