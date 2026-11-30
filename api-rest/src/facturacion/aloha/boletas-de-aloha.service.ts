import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { AlohaClient } from 'src/aloha/aloha.client';
import { ReservasDeAlohaRepository } from 'src/aloha/reservas.repository';
import { UserRole, type User } from 'src/users/entities/user.entity';
import { hoyEnChile } from '../../oportunidades/analisis/comun';
import { BoletasService } from '../boletas/boletas.service';
import { correoLimpio } from '../boletas/suelta';
import { CajaRepository } from '../caja/caja.repository';
import { recepcionSolicita, turnoParaEmitir } from '../caja/regla';
import { SolicitudesService } from '../solicitudes/solicitudes.service';
import type { BoletaDeAlohaDto } from './boletas-de-aloha.dto';
import { BoleteadoDeAlohaRepository } from './boleteado.repository';
import {
  YA_LLEGO,
  cabanaCorta,
  filasPorBoletear,
  lineaDeLaReserva,
} from './por-boletear';

/** Cuánto atrás se miran las reservas: una que salió hace más de dos
 *  meses ya no se boletea desde aquí. */
const DIAS_HACIA_ATRAS = 60;
const DIA = 24 * 60 * 60 * 1000;

/**
 * «POR BOLETEAR» DESDE ALOHA (doc 26 §4). Lo pagado en Aloha menos lo
 * boleteado, de las reservas que ya llegaron. Recepción manda la solicitud
 * (doc 19 §9.45); los demás cargos emiten directo. El monto nunca lo
 * escribe nadie: sale de Aloha, leído de nuevo justo antes de boletear.
 */
@Injectable()
export class BoletasDeAlohaService {
  constructor(
    private readonly reservas: ReservasDeAlohaRepository,
    private readonly cliente: AlohaClient,
    private readonly boleteado: BoleteadoDeAlohaRepository,
    private readonly boletas: BoletasService,
    private readonly solicitudes: SolicitudesService,
    private readonly caja: CajaRepository,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(BoletasDeAlohaService.name);
  }

  async porBoletear(companyId: number) {
    const hoy = hoyEnChile();
    const desde = hoyEnChile(new Date(Date.now() - DIAS_HACIA_ATRAS * DIA));
    const reservas = await this.reservas.yaLlegaron(companyId, YA_LLEGO, desde);
    const boleteado = await this.boleteado.deLasReservas(
      companyId,
      reservas.map((r) => r.reserva_id),
    );
    return {
      conectado: this.cliente.conectado,
      reservas: filasPorBoletear(reservas, boleteado, hoy),
    };
  }

  async boletear(user: User, reservaId: string, dto: BoletaDeAlohaDto) {
    const companyId = user.company_id;
    if (!(await this.reservas.una(companyId, reservaId)))
      throw new NotFoundException('Esa reserva de Aloha no está en Eventia');
    // Lo último de Aloha antes de boletear: el monto es lo pagado ahora.
    if (this.cliente.conectado)
      await this.reservas.guardar(
        companyId,
        await this.cliente.reserva(reservaId),
      );
    const reserva = await this.reservas.una(companyId, reservaId);
    if (!reserva) throw new NotFoundException('Esa reserva de Aloha no está');
    if (!YA_LLEGO.includes(reserva.estado ?? ''))
      throw new BadRequestException(
        'La reserva todavía no hace check-in en Aloha: se boletea al llegar',
      );
    const b = (await this.boleteado.deLasReservas(companyId, [reservaId])).get(
      reservaId,
    ) ?? { monto: 0, enCamino: false };
    if (b.enCamino)
      throw new ConflictException(
        'Esta reserva ya tiene una boleta en camino: espera que se apruebe o se rechace.',
      );
    const monto = reserva.pagado - b.monto;
    if (monto <= 0)
      throw new BadRequestException('Esta reserva no tiene nada por boletear');

    const pedido = {
      lineas: [lineaDeLaReserva(reserva, monto)],
      correo: correoLimpio(dto.correo),
      cabana: cabanaCorta(reserva),
      medioDePago: dto.medio_de_pago,
      alohaReservaId: reservaId,
    };
    this.logger.info(
      `boleta de la reserva de Aloha ${reserva.codigo ?? reservaId} por ${monto}`,
    );
    if (user.role === UserRole.RECEPCION)
      return {
        solicitud: await this.solicitudes.solicitarBoletaDeAloha(user, pedido),
      };
    // Los demás cargos emiten directo, con los candados de siempre (la
    // boleta queda amarrada a la reserva antes de mandarla).
    recepcionSolicita(user);
    const { documento, aviso } = await this.boletas.emitirSolicitada(user, {
      ...pedido,
      turnoDeCajaId: await turnoParaEmitir(user, this.caja),
    });
    return {
      boleta: {
        id: documento.id,
        folio: documento.folio,
        estado: documento.estado,
      },
      aviso,
    };
  }
}
