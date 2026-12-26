import {
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { createHash, timingSafeEqual } from 'crypto';

/** La llave de la rutina de correo de la empresa. Abre dos puertas: subir una
 *  orden de compra (doc 23) y saber qué correos ya atiende Eventia (doc 28
 *  §78). Sin `ROBOT_OC_KEY` y `ROBOT_OC_EMPRESA`, las dos están apagadas.
 *  Devuelve la empresa. */
export const empresaDelRobot = (
  config: Pick<ConfigService, 'get'>,
  dada: string | undefined,
): number => {
  const llave = config.get<string>('ROBOT_OC_KEY')?.trim();
  const empresa = Number(config.get<string>('ROBOT_OC_EMPRESA'));
  if (!llave || !Number.isInteger(empresa) || empresa <= 0)
    throw new ServiceUnavailableException('El robot de OC está apagado');
  const h = (s: string) => createHash('sha256').update(s).digest();
  if (!dada || !timingSafeEqual(h(dada.trim()), h(llave)))
    throw new UnauthorizedException('Llave del robot inválida');
  return empresa;
};
