import { Type } from 'class-transformer';
import {
  IsDateString,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  ValidateNested,
} from 'class-validator';
import { Quotation } from 'src/quotations/entities/quotation.entity';
import { PaymentTransaction } from '../entities/payment.entity';
import { SobranteDto } from './ordenar-pagos.dto';
import { UpdatePaymentTransactionDto } from './update-payment-transaction.dto';

// Registro de pago con "derrame": el monto se reparte en cascada entre las
// cuotas pendientes/vencidas (de la más próxima hacia adelante), creando una
// transacción por cada cuota tocada y marcando como pagadas las que se llenan.
export class CreateOverflowTransactionDto {
  @IsString()
  @IsNotEmpty()
  quotation_id: Quotation['id'];

  @IsNumber()
  @IsNotEmpty()
  @Min(1, { message: 'Amount debe ser mayor a 0' })
  amount: number;

  @IsString()
  @IsNotEmpty()
  payment_method: PaymentTransaction['payment_method'];

  @IsDateString()
  @IsNotEmpty()
  transaction_date: string;

  @IsString()
  @IsOptional()
  notes?: PaymentTransaction['notes'];

  @IsString()
  @IsOptional()
  receipt_photo_url?: PaymentTransaction['receipt_photo_url'];

  /**
   * Pagaron de más (doc 14, caso 353, sprint 2): qué se hace con lo que
   * pasa del total. Sin esto, un pago que pasa el total no se registra.
   */
  @IsOptional()
  @ValidateNested()
  @Type(() => SobranteDto)
  sobrante?: SobranteDto | null;
}

/** «Registrar pago»: ¿cuánto sobraría con este monto? (sprint 2). */
export class SobranteDelRegistroDto {
  @IsUUID()
  quotation_id: Quotation['id'];

  // Pesos enteros, como `SobranteDto.monto` (revisión del 11-12-2026).
  @IsInt()
  @Min(1)
  amount: number;
}

/**
 * «Rectificar pago» (Felipe, 11-12-2026): si el monto sube y pasa el saldo,
 * la misma pregunta de «Registrar pago»: qué se hace con lo que sobra.
 */
export class RectificarPagoDto extends UpdatePaymentTransactionDto {
  @IsOptional()
  @ValidateNested()
  @Type(() => SobranteDto)
  sobrante?: SobranteDto | null;
}
