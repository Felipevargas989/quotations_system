import { BadRequestException, Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { QuotationFollowupsService } from 'src/quotation-followups/quotation-followups.service';
import type { User } from 'src/users/entities/user.entity';
import type { Quotation } from './entities/quotation.entity';
import {
  revisarServicios,
  type RevisionDelServicio,
} from './revision-del-servicio';
import { RevisionDelServicioRepository } from './revision-del-servicio.repository';
import { fechaEnChile } from './seguimiento/elegibles';

// LA REVISIÓN ANTES DEL ENVÍO, del lado del motor (doc 13 §«La revisión de
// lo que lleva»). La usan los dos caminos que envían una cotización: el
// envío de las solicitadas con BelIA y «Enviar cotización» de la ficha.
// Un GRAVE frena el envío; se puede enviar igual solo escribiendo por qué
// («Revisado, sale igual»), y eso queda en la bitácora con el nombre de
// quien lo decidió.

/** Lo mínimo que se pide al motivo de «Revisado, sale igual». */
export const LARGO_MINIMO_DEL_MOTIVO = 5;

export type Revisada = RevisionDelServicio & {
  /** Con «Revisado, sale igual»: los graves pasan a avisos. */
  sale_igual?: boolean;
};

@Injectable()
export class RevisionDelEnvioService {
  constructor(
    private readonly repositorio: RevisionDelServicioRepository,
    private readonly bitacora: QuotationFollowupsService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(RevisionDelEnvioService.name);
  }

  async revisar(q: Quotation, companyId: number): Promise<RevisionDelServicio> {
    const secciones = await this.repositorio.secciones(companyId);
    return revisarServicios(q, secciones, fechaEnChile());
  }

  /** La revisión con la decisión de quien envía. Sin motivo y con graves,
   *  `graves` vuelve lleno y el que llama frena. Con motivo, anota la nota
   *  en la bitácora y los graves pasan a avisos. */
  async revisarParaEnviar(
    q: Quotation,
    user: User,
    saleIgual?: string | null,
  ): Promise<Revisada> {
    const r = await this.revisar(q, user.company_id);
    if (!r.graves.length) return r;
    const motivo = saleIgual?.trim() ?? '';
    if (!motivo) return r;
    if (motivo.length < LARGO_MINIMO_DEL_MOTIVO) {
      throw new BadRequestException(
        'Escribe por qué sale igual (al menos unas palabras).',
      );
    }
    const nota = `Revisado, sale igual. Lo que marcó la revisión: ${r.graves.join(' ')} Motivo: ${motivo}`;
    await this.bitacora.create(user, {
      quotation_id: q.id,
      note: nota.length > 2000 ? `${nota.slice(0, 1997)}...` : nota,
      tipo: 'otro',
    });
    this.logger.info(
      `N° ${q.quotation_number}: sale igual con ${r.graves.length} grave(s), decidido por ${user.full_name || user.id}`,
    );
    return { graves: [], avisos: [...r.graves, ...r.avisos], sale_igual: true };
  }
}
