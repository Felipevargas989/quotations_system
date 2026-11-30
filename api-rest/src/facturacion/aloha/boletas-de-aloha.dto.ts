import { IsEmail, IsIn, IsNotEmpty, MaxLength } from 'class-validator';
import {
  MEDIOS_DE_PAGO,
  type MedioDePago,
} from '../facturas/pago-de-la-factura';

/** La boleta de una reserva de Aloha (doc 26 §4): el monto sale de Aloha;
 *  recepción pone con qué pagó el huésped y a qué correo va. */
export class BoletaDeAlohaDto {
  // §9.45: el correo es obligatorio, la boleta se manda al huésped.
  @IsNotEmpty({ message: 'Falta el correo para enviarle la boleta' })
  @IsEmail({}, { message: 'Ese correo no es válido' })
  @MaxLength(200)
  correo: string;

  // §9.43: con qué pagó el huésped, para cuadrar la caja de recepción.
  @IsIn([...MEDIOS_DE_PAGO], {
    message:
      'Falta el medio de pago: efectivo, débito, crédito o transferencia',
  })
  medio_de_pago: MedioDePago;
}
