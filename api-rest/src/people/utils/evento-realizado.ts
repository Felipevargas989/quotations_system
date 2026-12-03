import { BadRequestException } from '@nestjs/common';
import { QuotationStatus } from '../../quotations/constants/constants';
import type { PeopleRepository } from '../people.repository';

/** El mensaje cuando falta la confirmación. La pantalla pregunta antes,
 *  así que solo se ve si alguien llama al motor sin preguntar. */
export const MENSAJE_EVENTO_REALIZADO =
  'Este evento ya se realizó: confirma en la pantalla que igual quieres agregar gente';

/**
 * EL EVENTO REALIZADO PIDE CONFIRMAR (doc 10 §19, 03-12-2026; reemplaza
 * el cierre del 30-11). Felipe: «que cuando un evento se marque realizado
 * siga bloqueando lo del evento… y la liquidación que se achure cuando se
 * liquide». El personal de un evento realizado y sin liquidar se sigue
 * corrigiendo; lo que cierra el personal es la liquidación (el candado).
 *
 * El resguardo de la #199 de 2025 (dos personas cargadas el 09-11-2026
 * en un evento realizado hacía un año, nunca liquidado): agregar a un
 * realizado pide `confirmar_realizado`, que la sábana manda solo después
 * de preguntar «Este evento ya se realizó: ¿agregar igual?». Vale para
 * `addStaff`, la única puerta que crea filas (silla vacía o alta). Sacar
 * y cambiar no preguntan. Sin evento (el staff) no hay nada que mirar.
 */
export const exigirConfirmacionSiRealizado = async (
  repo: Pick<PeopleRepository, 'estadoDeLaCotizacion'>,
  companyId: number,
  dto: { quotation_id?: string | null; confirmar_realizado?: boolean },
): Promise<void> => {
  const confirmado = dto.confirmar_realizado === true;
  // No es columna: sale del dto antes de que el alta lo escriba.
  delete dto.confirmar_realizado;
  if (!dto.quotation_id || confirmado) return;
  const estado = await repo.estadoDeLaCotizacion(companyId, dto.quotation_id);
  if (estado === QuotationStatus.REALIZADA) {
    throw new BadRequestException(MENSAJE_EVENTO_REALIZADO);
  }
};
