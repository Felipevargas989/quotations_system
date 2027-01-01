import { IsInt, Matches, Max, Min } from 'class-validator';

export class ImpuestoUnicoDto {
  @Matches(/^20\d{2}-(0[1-9]|1[0-2])$/, { message: 'El mes va como AAAA-MM' })
  mes: string;

  @IsInt()
  @Min(0)
  @Max(1_000_000_000)
  monto: number;
}
