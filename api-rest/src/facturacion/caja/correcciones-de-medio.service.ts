import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { User } from 'src/users/entities/user.entity';
import type { MedioDePago } from '../facturas/pago-de-la-factura';
import { SolicitudesRepository } from '../solicitudes/solicitudes.repository';
import type { CorregirMedioDto } from './caja.dto';
import { CajaRepository } from './caja.repository';
import { CajaService, nombreDelPerfil } from './caja.service';
import {
  medioPrincipal,
  mismasPartes,
  problemaDeLasPartes,
  type ParteDelPago,
} from './validacion';
import { partesDeLaVenta, type VentaDividida } from './venta-dividida';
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
  corregirMedio(
    user: User,
    turnoId: number,
    documentoId: number,
    dto: CorregirMedioDto,
  ) {
    return this.corregir(user, turnoId, dto, {
      documento_id: documentoId,
      solicitud_id: null,
    });
  }

  /** §9.45: la revisión corrige el medio de una solicitud del turno (la
   *  pendiente o la rechazada cuentan en la caja; la aprobada lo lleva a su
   *  documento). */
  corregirMedioDeSolicitud(
    user: User,
    turnoId: number,
    solicitudId: number,
    dto: CorregirMedioDto,
  ) {
    return this.corregir(user, turnoId, dto, {
      documento_id: null,
      solicitud_id: solicitudId,
    });
  }

  /** Con un solo medio queda en `correcciones_de_caja`; dividida, o de vuelta
   *  a uno solo, en `ventas_divididas` del turno (§9.90). */
  private async corregir(
    user: User,
    turnoId: number,
    dto: CorregirMedioDto,
    cual: Pick<VentaDividida, 'documento_id' | 'solicitud_id'>,
  ) {
    const companyId = user.company_id;
    const turno = await this.repo.turno(companyId, turnoId);
    if (!turno) throw new NotFoundException('Ese cierre no existe');
    const venta = (await this.caja.delTurno(companyId, [turnoId])).find((d) =>
      cual.solicitud_id != null
        ? d.solicitud_id === cual.solicitud_id
        : !d.solicitud_id && d.id === cual.documento_id,
    );
    // §9.89: la boleta de una cabaña no lleva plata: corregirla dejaba el
    // cambio anotado y el cuadre igual (caso del 26-12-2026).
    if (venta?.aloha_reserva_id)
      throw new ConflictException(
        'Es la boleta de una cabaña: corrige el medio en el pago de la cabaña',
      );
    const partes = dto.partes?.length
      ? dto.partes.map(({ medio, monto }): ParteDelPago => ({ medio, monto }))
      : null;
    const antes = venta ? partesDeLaVenta(turno.ventas_divididas, venta) : null;
    if (partes) {
      if (!turno.cerrada_en)
        throw new ConflictException(
          'La caja sigue abierta: se divide cuando la cierren',
        );
      const problema = venta && problemaDeLasPartes(partes, venta.total);
      if (problema) throw new BadRequestException(problema);
      if (antes && mismasPartes(antes, partes))
        return this.caja.cierre(user, turnoId);
    }
    const medio = partes ? medioPrincipal(partes) : dto.medio;
    const cambio =
      cual.solicitud_id != null
        ? await this.solicitudes.cambiarMedio(
            companyId,
            turnoId,
            cual.solicitud_id,
            medio,
          )
        : await this.repo.cambiarMedio(
            companyId,
            turnoId,
            cual.documento_id as number,
            medio,
          );
    if (!cambio)
      throw new NotFoundException(
        cual.solicitud_id != null
          ? 'Esa solicitud no es de este cierre'
          : 'Ese documento no es de este cierre',
      );
    if (venta && (partes || antes)) {
      await this.repo.cambiarTurno(companyId, turnoId, {
        ventas_divididas: [
          ...(turno.ventas_divididas ?? []),
          {
            ...cual,
            partes,
            antes: antes ?? [
              {
                medio: cambio.medio_antes as MedioDePago | null,
                monto: venta.total,
              },
            ],
            por: nombreDelPerfil(user),
            en: new Date().toISOString(),
          },
        ],
      });
      await volverARevisar(this.repo, user, turno);
    } else if (cambio.medio_antes !== medio) {
      await this.repo.anotarCorreccion({
        company_id: companyId,
        turno_id: turnoId,
        ...cual,
        medio_antes: cambio.medio_antes,
        medio_despues: medio,
        corregido_por: user.id ?? null,
        corregido_por_nombre: user.full_name ?? null,
      });
      await volverARevisar(this.repo, user, turno);
    }
    return this.caja.cierre(user, turnoId);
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
