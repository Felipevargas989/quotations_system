import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { User } from 'src/users/entities/user.entity';
import type { MedioDePago } from '../facturas/pago-de-la-factura';
import { SolicitudesRepository } from '../solicitudes/solicitudes.repository';
import type { CorregirMedioDto } from './caja.dto';
import { CajaRepository } from './caja.repository';
import { CajaService } from './caja.service';
import type { DocumentoDelTurno } from './cuadre';
import { volverARevisar } from './volver-a-revisar';

/**
 * EL MEDIO DE PAGO DE LO VENDIDO EN EL TURNO (doc 19 §9.43 y §9.45): quien
 * revisa corrige el de una boleta o el de una solicitud, y queda anotado. El
 * de una cabaña se corrige en su pago (§9.89).
 */
@Injectable()
export class CorreccionesDeMedioService {
  constructor(
    private readonly repo: CajaRepository,
    private readonly caja: CajaService,
    private readonly solicitudes: SolicitudesRepository,
  ) {}

  /** La revisión corrige el medio de pago de un documento del turno. */
  async corregirMedio(
    user: User,
    turnoId: number,
    documentoId: number,
    dto: CorregirMedioDto,
  ) {
    const companyId = user.company_id;
    const turno = await this.repo.turno(companyId, turnoId);
    if (!turno) throw new NotFoundException('Ese cierre no existe');
    await this.noEsDeCabana(
      companyId,
      turnoId,
      (d) => !d.solicitud_id && d.id === documentoId,
    );
    const cambio = await this.repo.cambiarMedio(
      companyId,
      turnoId,
      documentoId,
      dto.medio,
    );
    if (!cambio)
      throw new NotFoundException('Ese documento no es de este cierre');
    if (cambio.medio_antes !== dto.medio) {
      await this.repo.anotarCorreccion({
        company_id: companyId,
        turno_id: turnoId,
        documento_id: documentoId,
        medio_antes: cambio.medio_antes,
        medio_despues: dto.medio,
        corregido_por: user.id ?? null,
        corregido_por_nombre: user.full_name ?? null,
      });
      await volverARevisar(this.repo, user, turno);
    }
    return this.caja.cierre(user, turnoId);
  }

  /** §9.45: la revisión corrige el medio de una solicitud del turno (la
   *  pendiente o la rechazada cuentan en la caja; la aprobada lo lleva a su
   *  documento). */
  async corregirMedioDeSolicitud(
    user: User,
    turnoId: number,
    solicitudId: number,
    dto: CorregirMedioDto,
  ) {
    const companyId = user.company_id;
    const turno = await this.repo.turno(companyId, turnoId);
    if (!turno) throw new NotFoundException('Ese cierre no existe');
    await this.noEsDeCabana(
      companyId,
      turnoId,
      (d) => d.solicitud_id === solicitudId,
    );
    const cambio = await this.solicitudes.cambiarMedio(
      companyId,
      turnoId,
      solicitudId,
      dto.medio,
    );
    if (!cambio)
      throw new NotFoundException('Esa solicitud no es de este cierre');
    if (cambio.medio_antes !== dto.medio) {
      await this.repo.anotarCorreccion({
        company_id: companyId,
        turno_id: turnoId,
        documento_id: null,
        solicitud_id: solicitudId,
        medio_antes: cambio.medio_antes,
        medio_despues: dto.medio,
        corregido_por: user.id ?? null,
        corregido_por_nombre: user.full_name ?? null,
      });
      await volverARevisar(this.repo, user, turno);
    }
    return this.caja.cierre(user, turnoId);
  }

  /** §9.89: la boleta de una cabaña no lleva plata: corregirla dejaba el
   *  cambio anotado y el cuadre igual (caso del 26-12-2026). */
  private async noEsDeCabana(
    companyId: number,
    turnoId: number,
    esta: (d: DocumentoDelTurno) => boolean,
  ) {
    const d = (await this.caja.delTurno(companyId, [turnoId])).find(esta);
    if (d?.aloha_reserva_id)
      throw new ConflictException(
        'Es la boleta de una cabaña: corrige el medio en «Pagos de cabañas»',
      );
  }

  /** §9.89: el medio de las boletas de una reserva sigue al de su pago. */
  async medioDeLasBoletas(
    user: User,
    turnoId: number,
    reservaId: string,
    medio: MedioDePago,
  ) {
    const suyas = (await this.caja.delTurno(user.company_id, [turnoId])).filter(
      (d) => d.aloha_reserva_id === reservaId,
    );
    for (const d of suyas)
      await (d.solicitud_id
        ? this.solicitudes.cambiarMedio(
            user.company_id,
            turnoId,
            d.solicitud_id,
            medio,
          )
        : this.repo.cambiarMedio(user.company_id, turnoId, d.id, medio));
  }
}
