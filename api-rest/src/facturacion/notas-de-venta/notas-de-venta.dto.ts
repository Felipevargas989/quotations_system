import { Matches } from 'class-validator';

const FECHA = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

/** El período de «Emitidos» (doc 19 §9.84): las mismas fechas «desde» y
 *  «hasta» de la lista de Facturación (AAAA-MM-DD, las dos incluidas). */
export class PeriodoDeNotasDeVentaDto {
  @Matches(FECHA, { message: 'La fecha «desde» va como AAAA-MM-DD' })
  desde!: string;

  @Matches(FECHA, { message: 'La fecha «hasta» va como AAAA-MM-DD' })
  hasta!: string;
}
