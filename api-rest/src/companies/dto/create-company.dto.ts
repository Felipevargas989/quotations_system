import {
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { Company } from '../entities/company.entity';

export class CreateCompanyDto {
  @IsString()
  @IsNotEmpty()
  name: Company['name'];

  @IsString()
  @IsOptional()
  logo_url: Company['logo_url'];

  @IsString()
  @IsOptional()
  tagline: Company['tagline'];

  @IsObject()
  @IsOptional()
  colors: Company['colors'];

  @IsObject()
  @IsOptional()
  bank_details: Company['bank_details'];

  @IsObject()
  @IsOptional()
  notifications: Company['notifications'];

  @IsNumber()
  @IsOptional()
  high_value_threshold?: Company['high_value_threshold'];

  // Migración 160: el % de abono para reservar la fecha (0 a 100; null o 0
  // = la hoja de la cotización no muestra la línea).
  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  abono_reserva_pct?: number | null;

  // Migración 252: la hoja «Condiciones de la reserva» de la cotización. La
  // limpia el servicio (condiciones-de-la-reserva.ts); null = no sale.
  @IsObject()
  @IsOptional()
  condiciones_reserva?: Company['condiciones_reserva'];

  // Migraciones 95 y 96: marca para los correos de marketing.
  @IsString()
  @IsOptional()
  banner_url?: Company['banner_url'];

  @IsString()
  @IsOptional()
  whatsapp?: Company['whatsapp'];

  @IsString()
  @IsOptional()
  instagram?: Company['instagram'];

  @IsString()
  @IsOptional()
  facebook?: Company['facebook'];

  @IsString()
  @IsOptional()
  sitio_web?: Company['sitio_web'];

  // Migración 255: el mínimo de personas del formulario público (null =
  // sin mínimo) y los dos botones del aviso de grupos chicos.
  @IsInt()
  @Min(2)
  @Max(1000)
  @IsOptional()
  minimo_personas_formulario?: number | null;

  @IsString()
  @MaxLength(300)
  @IsOptional()
  enlace_reservas?: string | null;

  @IsString()
  @MaxLength(300)
  @IsOptional()
  enlace_carta?: string | null;
}
