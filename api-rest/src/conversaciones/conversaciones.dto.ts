import { IsIn, IsString, MaxLength, MinLength } from 'class-validator';

export class ResponderDto {
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  texto: string;
}

export class CambiarEstadoDto {
  @IsIn(['persona', 'cerrada'])
  estado: 'persona' | 'cerrada';
}

export class ConectarDto {
  @IsString()
  @MinLength(20)
  @MaxLength(1000)
  llave: string;
}
