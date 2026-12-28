import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { QUIEN_COBRA, type QuienCobra } from 'src/aloha/canales';
import {
  MEDIOS_DE_PAGO,
  type MedioDePago,
} from '../facturas/pago-de-la-factura';

const CANAL = /^[a-z0-9_]{2,40}$/;

/** Qué se cobró (doc 26 §7.3): del tarifario, o «Otro» escrito. */
export class ConceptoDelPagoDto {
  @IsOptional()
  @IsInt()
  tarifario_id?: number | null;

  @IsOptional()
  @IsInt({ message: 'La cantidad va en números enteros' })
  @Min(1)
  @Max(1000)
  cantidad?: number;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  nombre?: string;

  @IsOptional()
  @IsInt({ message: 'El monto va en pesos enteros' })
  @Min(1)
  @Max(100_000_000)
  monto?: number;

  /** Comprado en recepción: no está en Aloha. */
  @IsOptional()
  @IsBoolean()
  aparte?: boolean;
}

/** «Registrar pago» (doc 26 §7). */
export class RegistrarPagoDto {
  @Matches(CANAL, { message: 'Falta de dónde viene la reserva' })
  canal: string;

  @IsInt({ message: 'El monto va en pesos enteros' })
  @Min(1, { message: 'Falta el monto' })
  @Max(100_000_000)
  monto: number;

  @IsIn([...MEDIOS_DE_PAGO], { message: 'Falta con qué pagó' })
  medio: MedioDePago;

  /** Una por ventana abierta: dos clics no registran dos pagos. */
  @IsUUID()
  llave: string;

  /** Pagó menos de lo que faltaba y no queda nada más por cobrar. */
  @IsOptional()
  @IsBoolean()
  sin_saldo?: boolean;

  /** Un extra (tinaja, tablita) de una reserva que ya cobró el canal. */
  @IsOptional()
  @IsBoolean()
  extra?: boolean;

  /** Qué es lo pendiente en Aloha y lo comprado aquí (§7.3). */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => ConceptoDelPagoDto)
  conceptos?: ConceptoDelPagoDto[];
}

/** No se cobra en recepción: ya estaba pagada, o la cobra el canal. */
export class SinCobroDto {
  @Matches(CANAL, { message: 'Falta de dónde viene la reserva' })
  canal: string;
}

/** Doc 26 §7.5: Aloha solo dice «tarjeta». */
export class MarcarTarjetaDto {
  @IsIn(['debito', 'credito'], { message: 'Elige débito o crédito' })
  medio: 'debito' | 'credito';
}

export class QuienCobraDto {
  @IsOptional()
  @IsIn([...QUIEN_COBRA])
  quien?: QuienCobra | null;
}
