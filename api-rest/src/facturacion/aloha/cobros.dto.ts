import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsUUID,
  Matches,
  Max,
  Min,
} from 'class-validator';
import { QUIEN_COBRA, type QuienCobra } from 'src/aloha/canales';
import {
  MEDIOS_DE_PAGO,
  type MedioDePago,
} from '../facturas/pago-de-la-factura';

const CANAL = /^[a-z0-9_]{2,40}$/;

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
}

/** No se cobra en recepción: ya estaba pagada, o la cobra el canal. */
export class SinCobroDto {
  @Matches(CANAL, { message: 'Falta de dónde viene la reserva' })
  canal: string;
}

export class QuienCobraDto {
  @IsOptional()
  @IsIn([...QUIEN_COBRA])
  quien?: QuienCobra | null;
}
