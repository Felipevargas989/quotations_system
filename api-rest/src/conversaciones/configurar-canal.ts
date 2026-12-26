import { BadRequestException } from '@nestjs/common';
import type { ConfigurarCanalDto } from './conversaciones.dto';
import type { Canal } from './conversaciones.repository';
import { esSimulado } from './simulado';

/** Lo que se guarda al configurar un canal, ya revisado (doc 28 §31). */
export const cambiosDelCanal = (
  canal: Pick<Canal, 'tipo'>,
  dto: ConfigurarCanalDto,
  puede: { reservar: boolean; cotizar: boolean; aCargo: { id: string }[] },
): Partial<
  Pick<
    Canal,
    | 'nombre'
    | 'belia'
    | 'cuando'
    | 'reserva_sola'
    | 'cotiza_sola'
    | 'cierra_sola'
    | 'escribe_primero'
    | 'empresas_a'
    | 'pasa_a'
  >
> => {
  const nombre = dto.nombre?.trim();
  if (nombre === '') throw new BadRequestException('Escribe un nombre.');
  if (dto.reserva_sola && !esSimulado(canal) && !puede.reservar)
    throw new BadRequestException(
      'Todavía no se puede reservar sola: falta que Aloha lo autorice.',
    );
  if (dto.cotiza_sola && !puede.cotizar)
    throw new BadRequestException(
      'Para cotizar sola falta un plan que cotiza con IA.',
    );
  for (const quien of [dto.empresas_a, dto.pasa_a])
    if (quien && !puede.aCargo.some((p) => p.id === quien))
      throw new BadRequestException('Esa persona no ve este canal.');
  return {
    ...(nombre && { nombre }),
    ...(dto.belia && { belia: dto.belia }),
    ...(dto.cuando && { cuando: dto.cuando }),
    ...(dto.reserva_sola !== undefined && { reserva_sola: dto.reserva_sola }),
    ...(dto.cotiza_sola !== undefined && { cotiza_sola: dto.cotiza_sola }),
    ...(dto.cierra_sola !== undefined && { cierra_sola: dto.cierra_sola }),
    ...(dto.escribe_primero !== undefined && {
      escribe_primero: dto.escribe_primero,
    }),
    ...(dto.empresas_a !== undefined && { empresas_a: dto.empresas_a }),
    ...(dto.pasa_a !== undefined && { pasa_a: dto.pasa_a }),
  };
};
