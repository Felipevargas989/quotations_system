import { IsBoolean, IsInt, Matches, Max, Min } from 'class-validator';

export class AvisosDto {
  @IsInt()
  canal_id: number;

  @Matches(/^[+\d\s()-]{8,25}$/, { message: 'Revisa el teléfono.' })
  telefono: string;

  @IsInt()
  @Min(6)
  @Max(12)
  hora: number;

  @IsBoolean()
  activo: boolean;

  @IsBoolean()
  dia: boolean;

  @IsBoolean()
  pendientes: boolean;

  @IsBoolean()
  chats: boolean;
}
