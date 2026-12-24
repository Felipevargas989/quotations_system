import {
  IsBoolean,
  IsInt,
  IsOptional,
  Matches,
  Max,
  Min,
} from 'class-validator';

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

  // Opcionales: la pantalla de antes no los manda.
  @IsOptional()
  @IsBoolean()
  restaurante?: boolean;

  @IsOptional()
  @IsBoolean()
  contingencias?: boolean;

  @IsOptional()
  @IsInt()
  @Min(15)
  @Max(21)
  hora_restaurante?: number;
}
