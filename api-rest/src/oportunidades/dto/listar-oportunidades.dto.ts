import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';

export const ESTADOS_OPORTUNIDAD = [
  'nueva',
  'en_estudio',
  'postulada',
  'ganada',
  'perdida',
  'descartada',
  // Seguir una licitación sin postularla (decisión 30, migración 144).
  'seguida',
] as const;
export type EstadoOportunidad = (typeof ESTADOS_OPORTUNIDAD)[number];

export class ListarOportunidadesDto {
  /** Solo lo que sigue abierto (cierre futuro o sin cierre). Si no viene,
   *  sí: la bandeja es de lo vigente; lo cerrado es historial. */
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true' || value === '1')
  @IsBoolean()
  vigentes?: boolean;

  @IsOptional()
  @IsIn(['verde', 'amarillo', 'rojo'])
  semaforo?: 'verde' | 'amarillo' | 'rojo';

  /** Todo menos las rojas (lo sin leer incluido). La bandeja lo pide
   *  primero y las rojas aparte, por detrás: el 01-12-2026 eran 1.325 de
   *  1.333 y hacían esperar a las 8 que importan (medición de salud). */
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true' || value === '1')
  @IsBoolean()
  sin_rojas?: boolean;

  /** Lo que «Por revisar» muestra de partida: todo menos las rojas, más las
   *  rojas de comuna cercana (el reciclaje). Lo pide la bandeja primero;
   *  el resto de las rojas llega por detrás (Felipe, 01-12-2026). */
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true' || value === '1')
  @IsBoolean()
  de_partida?: boolean;

  @IsOptional()
  @IsIn(ESTADOS_OPORTUNIDAD)
  estado?: EstadoOportunidad;

  @IsOptional()
  @IsIn(['licitacion', 'compra_agil'])
  tipo?: 'licitacion' | 'compra_agil';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5000)
  limite?: number;
}
