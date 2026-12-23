import { BadRequestException } from '@nestjs/common';
import type { ConfigurarCanalDto } from './conversaciones.dto';
import type { Canal } from './conversaciones.repository';

/** Lo que se guarda al configurar un canal, ya revisado (doc 28 §31). */
export const cambiosDelCanal = (
  canal: Pick<Canal, 'tipo'>,
  dto: ConfigurarCanalDto,
  puedeReservar: boolean,
): Partial<Pick<Canal, 'nombre' | 'belia' | 'cuando' | 'reserva_sola'>> => {
  const nombre = dto.nombre?.trim();
  if (nombre === '') throw new BadRequestException('Escribe un nombre.');
  if (dto.reserva_sola && canal.tipo !== 'prueba' && !puedeReservar)
    throw new BadRequestException(
      'Todavía no se puede reservar sola: falta que Aloha lo autorice.',
    );
  return {
    ...(nombre && { nombre }),
    ...(dto.belia && { belia: dto.belia }),
    ...(dto.cuando && { cuando: dto.cuando }),
    ...(dto.reserva_sola !== undefined && { reserva_sola: dto.reserva_sola }),
  };
};
