import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  MEDIOS_DE_PAGO,
  type MedioDePago,
} from '../facturas/pago-de-la-factura';
import {
  MEDIOS_QUE_SE_VALIDAN,
  RESULTADOS,
  type MedioValidable,
  type ResultadoDeLaRevision,
} from './validacion';

/**
 * LO QUE LLEGA A LA CAJA DE RECEPCIÓN (doc 19 §9.43, sprint 2). Quién abre y
 * quién cierra no se escriben: salen del perfil de la sesión (Felipe, 09-11:
 * *"el quién abre debe ser asociado al perfil que está abriendo la caja,
 * que no sea escrito a mano"*).
 */

const PESOS = { message: 'Va en pesos, sin decimales' };
const NO_NEGATIVO = { message: 'No puede ser negativo' };

export class AbrirCajaDto {
  @IsInt(PESOS)
  @Min(0, NO_NEGATIVO)
  sencillo: number;
}

export class RetiroDeCajaDto {
  @IsInt(PESOS)
  @Min(1, { message: 'El retiro tiene que ser mayor que cero' })
  monto: number;

  @IsString()
  @IsNotEmpty({ message: 'Falta el motivo del retiro' })
  @MaxLength(120)
  motivo: string;
}

/** §9.51: la plata que entra a la caja (la mandan el dueño o la
 *  administradora; quién, en el motivo). No es venta. */
export class IngresoDeCajaDto {
  @IsInt(PESOS)
  @Min(1, { message: 'El ingreso tiene que ser mayor que cero' })
  monto: number;

  @IsString()
  @IsNotEmpty({ message: 'Falta el motivo del ingreso' })
  @MaxLength(120)
  motivo: string;
}

/** §9.56: la plata que sale de la caja para pagar algo (un taxi). El
 *  motivo dice en qué se gastó. */
export class GastoDeCajaDto {
  @IsInt(PESOS)
  @Min(1, { message: 'El gasto tiene que ser mayor que cero' })
  monto: number;

  @IsString()
  @IsNotEmpty({ message: 'Falta en qué se gastó' })
  @MaxLength(120)
  motivo: string;
}

/** El cierre ciego: los cuatro montos que tiene quien cierra. */
export class CerrarCajaDto {
  @IsInt(PESOS)
  @Min(0, NO_NEGATIVO)
  efectivo: number;

  @IsInt(PESOS)
  @Min(0, NO_NEGATIVO)
  debito: number;

  @IsInt(PESOS)
  @Min(0, NO_NEGATIVO)
  credito: number;

  @IsInt(PESOS)
  @Min(0, NO_NEGATIVO)
  transferencia: number;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  comentario?: string | null;

  /** §9.49: cuántas pulseras le quedan, contadas a ciegas. Se pide solo si
   *  la empresa las cuenta (`cuenta_pulseras` del estado de la caja). */
  @IsOptional()
  @IsInt({ message: 'Las pulseras van enteras' })
  @Min(0, NO_NEGATIVO)
  @Max(100000, { message: 'Son demasiadas pulseras' })
  pulseras?: number | null;
}

export class ParteDelPagoDto {
  @IsIn([...MEDIOS_DE_PAGO], {
    message: 'El medio de pago es efectivo, débito, crédito o transferencia',
  })
  medio: MedioDePago;

  @IsInt(PESOS)
  @Min(1, { message: 'Cada parte tiene que ser mayor que cero' })
  monto: number;
}

export class CorregirMedioDto {
  @IsIn([...MEDIOS_DE_PAGO], {
    message: 'El medio de pago es efectivo, débito, crédito o transferencia',
  })
  medio: MedioDePago;

  /** §9.90: la venta pagada con dos medios; sin ellas, entera con `medio`. */
  @IsOptional()
  @IsArray()
  @ArrayMinSize(2, { message: 'Dividida va en dos medios o más' })
  @ArrayMaxSize(MEDIOS_DE_PAGO.length)
  @ValidateNested({ each: true })
  @Type(() => ParteDelPagoDto)
  partes?: ParteDelPagoDto[] | null;
}

/** §9.86: lo que anota o corrige quien revisa, con la caja ya cerrada. El
 *  medio es solo de los ingresos: un retiro o un gasto sale del efectivo. */
export class MovimientoDelCierreDto {
  @IsIn(['ingreso', 'retiro', 'gasto'], {
    message: 'El movimiento es un ingreso, un retiro o un gasto',
  })
  tipo: 'ingreso' | 'retiro' | 'gasto';

  @IsInt(PESOS)
  @Min(1, { message: 'El monto tiene que ser mayor que cero' })
  monto: number;

  @IsString()
  @IsNotEmpty({ message: 'Falta el motivo' })
  @MaxLength(120)
  motivo: string;

  @IsOptional()
  @IsIn([...MEDIOS_DE_PAGO], {
    message: 'El medio de pago es efectivo, débito, crédito o transferencia',
  })
  medio?: MedioDePago;
}

/** §9.86: el pago de un evento que entró por esta caja. */
export class PagoDeEventoDto {
  @IsUUID('all', { message: 'Ese pago no existe' })
  pago_grupo: string;

  @IsIn([...MEDIOS_DE_PAGO], {
    message: 'El medio de pago es efectivo, débito, crédito o transferencia',
  })
  medio: MedioDePago;
}

/** §9.89: lo que quien revisa valida sobre lo informado. El efectivo no:
 *  se explica con movimientos. */
export class ValidarMedioDto {
  @IsIn([...MEDIOS_QUE_SE_VALIDAN], {
    message: 'Se valida débito, crédito o transferencia',
  })
  medio: MedioValidable;

  /** Nulo: vuelve a lo que informó recepción. */
  @IsOptional()
  @IsInt(PESOS)
  @Min(0, NO_NEGATIVO)
  monto?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  motivo?: string | null;
}

/** §9.89: con qué se pagó la cabaña; con dos o más partes, dividido. */
export class CorregirPagoDeCabanaDto {
  @IsArray()
  @ArrayMinSize(1, { message: 'Falta el medio de pago' })
  @ArrayMaxSize(MEDIOS_DE_PAGO.length)
  @ValidateNested({ each: true })
  @Type(() => ParteDelPagoDto)
  partes: ParteDelPagoDto[];
}

/** Doc 26 §7.5: si un pago de Aloha que llegó tarde (o que anularon tarde)
 *  suma en este cierre. */
export class DecidirPagoDeAlohaDto {
  @IsBoolean({ message: 'Falta decir si suma' })
  suma: boolean;
}

export class RevisarCierreDto {
  /** §9.89. Sin él (la pantalla de antes), lo dice la diferencia. */
  @IsOptional()
  @IsIn([...RESULTADOS], { message: 'Esa decisión no existe' })
  resultado?: ResultadoDeLaRevision;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  nota?: string | null;
}

/** «Lo vendido» (sprint 3): el período y, si se elige, la persona. */
export class LoVendidoQueryDto {
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Desde va como AAAA-MM-DD' })
  desde: string;

  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Hasta va como AAAA-MM-DD' })
  hasta: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  persona?: string;
}
