import { BadRequestException } from '@nestjs/common';
import { QuotationStatus } from '../../quotations/constants/constants';
import type { PeopleRepository } from '../people.repository';

/**
 * EN UN EVENTO REALIZADO NO SE PONE GENTE (Felipe, 30-11-2026: «al
 * marcar realizado, que nadie pueda cargar gente»). Gestión ya se
 * cerraba, pero la Planificación no: así quedaron dos personas en la
 * #199 de 2025, cargadas el 09-11-2026. El candado vive en `addStaff`,
 * la única puerta que crea filas (sillas vacías y altas), para que
 * ninguna pantalla lo salte. Sacar, cambiar y la liquidación siguen por
 * sus propias puertas. Sin evento (el staff) no hay nada que mirar.
 */
export const noEsEventoRealizado = async (
  repo: Pick<PeopleRepository, 'estadoDeLaCotizacion'>,
  companyId: number,
  quotationId?: string | null,
): Promise<void> => {
  if (!quotationId) return;
  const estado = await repo.estadoDeLaCotizacion(companyId, quotationId);
  if (estado === QuotationStatus.REALIZADA) {
    throw new BadRequestException(
      'Ese evento ya está realizado: no se le puede cargar gente',
    );
  }
};
