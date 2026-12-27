import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { User } from 'src/users/entities/user.entity';
import { textoLimpio } from '../archivo/texto';
import type {
  CorregirPagoDeCabanaDto,
  RevisarCierreDto,
  ValidarMedioDto,
} from './caja.dto';
import { CajaRepository } from './caja.repository';
import { CajaService, nombreDelPerfil } from './caja.service';
import { CorreccionesDeMedioService } from './correcciones-de-medio.service';
import {
  medioPrincipal,
  problemaDeLasPartes,
  validacionDe,
  type ParteDelPago,
} from './validacion';
import { volverARevisar } from './volver-a-revisar';

/**
 * ADMINISTRACIÓN VALIDA Y APRUEBA LA CAJA (doc 19 §9.89).
 *
 * Felipe, 27-12-2026: Camila *"está haciendo sus ajustes, pero no se están
 * viendo reflejados para que las cajas cierren finalmente cuadradas"*. Cada
 * cambio responde el cierre entero, ya recalculado.
 */
@Injectable()
export class ValidacionDelCierreService {
  constructor(
    private readonly repo: CajaRepository,
    private readonly caja: CajaService,
    private readonly medios: CorreccionesDeMedioService,
  ) {}

  /** Lo validado en un medio; sin monto, vuelve a lo informado. */
  async validar(user: User, id: number, dto: ValidarMedioDto) {
    const turno = await this.cerradaO409(user.company_id, id);
    const informado = turno[`declarado_${dto.medio}`] ?? 0;
    // Validar lo mismo que se informó es no tener ajuste.
    const monto =
      dto.monto == null || dto.monto === informado ? null : dto.monto;
    const motivo = textoLimpio(dto.motivo) || null;
    if (monto != null && !motivo)
      throw new BadRequestException('Falta el motivo');
    const actual = validacionDe(turno.validaciones, dto.medio);
    if (
      (actual?.monto ?? null) !== monto ||
      (monto != null && actual?.motivo !== motivo)
    ) {
      await this.repo.cambiarTurno(user.company_id, id, {
        validaciones: [
          ...(turno.validaciones ?? []),
          {
            medio: dto.medio,
            monto,
            motivo: monto == null ? null : motivo,
            por: nombreDelPerfil(user),
            en: new Date().toISOString(),
          },
        ],
      });
      await volverARevisar(this.repo, user, turno);
    }
    return this.caja.cierre(user, id);
  }

  /** El medio del pago de una cabaña, o el pago dividido en varios. El monto
   *  no cambia. La boleta de la reserva lo sigue. */
  async corregirPago(
    user: User,
    id: number,
    pagoId: number,
    dto: CorregirPagoDeCabanaDto,
  ) {
    const companyId = user.company_id;
    const turno = await this.cerradaO409(companyId, id);
    const pagos = await this.repo.pagosDeAloha(companyId, [id]);
    const pago = pagos.find((p) => p.id === pagoId);
    if (!pago) throw new NotFoundException('Ese pago no es de este cierre');
    const problema = problemaDeLasPartes(dto.partes, pago.monto);
    if (problema) throw new BadRequestException(problema);
    const partes = dto.partes.map(
      ({ medio, monto }): ParteDelPago => ({ medio, monto }),
    );
    const antes = pago.partes ?? [{ medio: pago.medio, monto: pago.monto }];
    const clave = (ps: { medio: string; monto: number }[]) =>
      ps
        .map((p) => `${p.medio}:${p.monto}`)
        .sort()
        .join();
    if (clave(antes) !== clave(partes)) {
      const medio = medioPrincipal(partes);
      const cambiado = await this.repo.cambiarPago(companyId, id, pagoId, {
        medio,
        partes: partes.length > 1 ? partes : null,
        cambios: [
          ...(pago.cambios ?? []),
          { antes, por: nombreDelPerfil(user), en: new Date().toISOString() },
        ],
      });
      if (!cambiado)
        throw new ConflictException('Ese pago ya se había quitado');
      // Con dos pagos de la misma reserva no se sabe a cuál seguir.
      if (
        pago.reserva_id &&
        pagos.filter((p) => p.reserva_id === pago.reserva_id).length === 1
      )
        await this.medios.medioDeLasBoletas(user, id, pago.reserva_id, medio);
      await volverARevisar(this.repo, user, turno);
    }
    return this.caja.cierre(user, id);
  }

  /** Aprobar, aprobar con diferencia o dejar observada. Sin resultado (la
   *  pantalla de antes) lo dice la diferencia. */
  async revisar(user: User, id: number, dto: RevisarCierreDto) {
    const turno = await this.cerradaO409(
      user.company_id,
      id,
      'Solo se revisa una caja cerrada',
    );
    const { cuadre } = await this.caja.cierre(user, id);
    // Por medio, no por el total: débito y crédito se pueden compensar.
    const cuadra = cuadre.lineas.every((l) => l.diferencia === 0);
    const nota = textoLimpio(dto.nota) || null;
    const resultado = dto.resultado ?? (cuadra ? 'aprobada' : 'con_diferencia');
    if (dto.resultado === 'aprobada' && !cuadra)
      throw new ConflictException(
        'La caja no cuadra: apruébala con diferencia o déjala observada',
      );
    if (dto.resultado === 'con_diferencia' && cuadra)
      throw new ConflictException('La caja cuadra: apruébala');
    if (dto.resultado && dto.resultado !== 'aprobada' && !nota)
      throw new BadRequestException('Falta el motivo');
    const en = new Date().toISOString();
    const quien = user.full_name ?? null;
    // Observada sigue por resolver: no queda revisada.
    const aprobada = resultado !== 'observada';
    await this.repo.cambiarTurno(user.company_id, id, {
      resultado_revision: resultado,
      nota_revision: nota,
      revisado_por: aprobada ? (user.id ?? null) : null,
      revisado_por_nombre: aprobada ? quien : null,
      revisado_en: aprobada ? en : null,
      revisiones: [
        ...(turno.revisiones ?? []),
        { resultado, nota, por: quien, en },
      ],
    });
    return this.caja.cierre(user, id);
  }

  private async cerradaO409(
    companyId: number,
    id: number,
    aviso = 'La caja sigue abierta: se valida cuando la cierren',
  ) {
    const turno = await this.repo.turno(companyId, id);
    if (!turno) throw new NotFoundException('Ese cierre no existe');
    if (!turno.cerrada_en) throw new ConflictException(aviso);
    return turno;
  }
}
