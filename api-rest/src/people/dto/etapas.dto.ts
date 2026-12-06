import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

const DIA = /^\d{4}-\d{2}-\d{2}$/;

// ---- El ciclo de la ficha ----
// "cerrada" NO entra por acá: solo por /sheets/cerrar, que valida el
// candado de la plata.
export class UpsertSheetDto {
  @IsUUID()
  quotation_id: string;

  @IsIn(['armando', 'confirmado', 'trabajado'])
  status: string;
}

export class CerrarFichaDto {
  @IsUUID()
  quotation_id: string;
}

/** Reabrir una liquidación: un evento (quotation_id) o un día de
 *  restaurante (day). Uno de los dos. */
export class ReabrirLiquidacionDto {
  @IsOptional()
  @IsUUID()
  quotation_id?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  day?: string;

  // Con propina repartida adentro, reabrir pide confirmar (doc 10 §14):
  // sin esto el motor responde 409 con cuánto hay y entre cuántos.
  @IsOptional()
  @IsBoolean()
  confirmado?: boolean;
}

// ---- Los pozos de propina ----
export class CreatePoolDto {
  @IsOptional()
  @IsUUID()
  quotation_id?: string | null;

  @IsOptional()
  @Matches(DIA, { message: 'El día va como 2026-08-14' })
  day?: string | null;

  @IsOptional()
  @IsString()
  area?: string | null;

  @IsOptional()
  @IsNumber()
  first_amount?: number;

  @IsOptional()
  @IsNumber()
  second_amount?: number;
}

export class UpdatePoolDto {
  @IsOptional()
  @IsNumber()
  first_amount?: number;

  @IsOptional()
  @IsNumber()
  second_amount?: number;

  @IsOptional()
  @IsString()
  area?: string | null;
}

export class PorcentajeDto {
  // NULL = las filas sin cargo asignado.
  @IsOptional()
  @IsInt()
  role_id?: number | null;

  @IsNumber()
  pct: number;
}

/** La fila solo-de-propina de un invitado del evento, creada o
 *  corregida desde la tabla del día (Felipe, 24-08: "dentro de la
 *  lista de quiénes trabajaron... con la opción de un extra y el chip
 *  de sin propina"). */
export class SoloPropinaDto {
  @IsInt()
  evento_staff_id: number;

  @IsOptional()
  @IsNumber()
  amount?: number | null;

  @IsOptional()
  @IsBoolean()
  no_tip?: boolean;
}

export class RepartirDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PorcentajeDto)
  porcentajes: PorcentajeDto[];

  /** Solo en pozos de DÍA de restaurante: ids de jornadas de EVENTO de
   *  ese día cuya gente entra también al pozo del día (Felipe, 24-08:
   *  atendieron al grupo y después las mesas). El sistema les crea la
   *  fila solo-de-propina por dentro. */
  @IsOptional()
  @IsArray()
  @IsInt({ each: true })
  invitados?: number[];

  /** El monto del pozo, en el MISMO viaje (Felipe, 25-08: "se demora
   *  mucho el cálculo de propina" — guardar el pozo era un request
   *  aparte, con su preflight). Si viene, el reparto lo guarda antes
   *  de repartir. */
  @IsOptional()
  @IsNumber()
  monto?: number;
}

// ---- Las estrellas ----
export class CreateReviewDto {
  @IsInt()
  person_id: number;

  @IsOptional()
  @IsUUID()
  quotation_id?: string | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(5)
  stars?: number | null;

  @IsOptional()
  @IsString()
  note?: string | null;
}

// ---- La nómina ----
// No es una semana: es un SELECTOR de qué se liquida. Todo lo
// pendiente hasta una fecha, un rango, o eventos sueltos.
/**
 * QUÉ se liquida, sin decidir todavía si se genera. La vista previa usa
 * solo esto: no crea nada, así que no tiene por qué pedir un nombre de
 * nómina — pedirlo hacía fallar la revisión con "label must be a
 * string" (Felipe, 16-08).
 */
export class SeleccionPayrollDto {
  @IsOptional()
  @Matches(DIA)
  hasta?: string;

  @IsOptional()
  @Matches(DIA)
  desde?: string;

  @IsOptional()
  @IsArray()
  @IsUUID(undefined, { each: true })
  quotation_ids?: string[];

  /**
   * DÍAS SUELTOS DE RESTAURANTE (Felipe, 16-08): "el botón de liquidar
   * días que liquide esos días que están repartidos y no todo".
   *
   * Cuando viene, manda por sobre las fechas: la nómina se arma con
   * esos días Y SOLO con lo que no es de un evento. Sin esto, un rango
   * que cubriera la semana se llevaba también los eventos de esa
   * semana, que se liquidan por su cuenta.
   */
  @IsOptional()
  @IsArray()
  @Matches(DIA, { each: true })
  dias?: string[];
}

/** La misma selección, más el nombre con que nace la nómina. */
/** La misma revisión, pero para UN evento todavía abierto: qué quedaría
 *  por pagar si se liquida ahora (Felipe, 18-08). */
export class PreviaPreliminarDto {
  @IsUUID()
  quotation_id: string;
}

export class CreatePayrollDto extends SeleccionPayrollDto {
  @IsString()
  label: string;
}

export class PagoDto {
  @IsInt()
  person_id: number;

  @IsOptional()
  @IsBoolean()
  jornada_paid?: boolean;

  @IsOptional()
  @IsBoolean()
  propina_paid?: boolean;
}

/**
 * A QUIÉNES DE UNA NÓMINA (doc 10 §22): las fichas de las líneas que la
 * pantalla muestra. Una línea consolidada por RUT trae dos fichas.
 */
export class PersonasDeLaNominaDto {
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(500)
  @IsInt({ each: true })
  person_ids: number[];
}

/** «Seleccionada en el banco» (true), o «Quitar» y «Se cayó el banco»
 *  (false). */
export class SeleccionEnElBancoDto extends PersonasDeLaNominaDto {
  @IsBoolean()
  seleccionada: boolean;
}

// ---- Las notas del día ----
// Recados operativos: "llegan a las 11, el bus se estaciona atrás".
export class CreateDayNoteDto {
  @Matches(DIA, { message: 'El día va como 2026-08-14' })
  day: string;

  @IsOptional()
  @IsUUID()
  quotation_id?: string | null;

  @IsString()
  text: string;
}

export class UpdateDayNoteDto {
  @IsOptional()
  @IsString()
  text?: string;

  @IsOptional()
  @IsBoolean()
  done?: boolean;
}
