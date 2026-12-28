import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { AlohaClient } from 'src/aloha/aloha.client';
import { nombreDelCanal } from 'src/aloha/canales';
import type { ReservaDeAloha } from 'src/aloha/reservas.repository';
import { ReservasDeAlohaRepository } from 'src/aloha/reservas.repository';
import { UserRole, type User } from 'src/users/entities/user.entity';
import { hoyEnChile } from '../../oportunidades/analisis/comun';
import type { LineaDeDetalle } from '../archivo/tipos';
import { BoletasService } from '../boletas/boletas.service';
import { correoLimpio } from '../boletas/suelta';
import { CajaRepository } from '../caja/caja.repository';
import { recepcionSolicita, turnoParaEmitir } from '../caja/regla';
import { FacturasService } from '../facturas/facturas.service';
import { normalizada } from '../facturas/normalizada';
import { SolicitudesService } from '../solicitudes/solicitudes.service';
import type { BoletaDeAlohaDto } from './boletas-de-aloha.dto';
import { BoleteadoDeAlohaRepository } from './boleteado.repository';
import { medioCobrado } from './cobro';
import { CobrosRepository } from './cobros.repository';
import { conceptosSinDocumento } from './conceptos';
import { EntradaAutomaticaService } from './entrada-automatica.service';
import {
  cabanaCorta,
  conLoDeFuera,
  conLoRegistrado,
  desdeDePorBoletear,
  enOtraMoneda,
  facturaDeLaReserva,
  faltaEnOtraMoneda,
  filasPorBoletear,
  lineasDeLaReserva,
  porBoletearDe,
  problemaDelMonto,
  type BoleteadoDeLaReserva,
} from './por-boletear';

const nombreDelCanalSi = (c: string | null | undefined) =>
  c ? nombreDelCanal(c) : null;

/**
 * «POR BOLETEAR» DESDE ALOHA (doc 26 §4 y §5). Lo pagado en Aloha menos
 * lo boleteado, cuando el huésped hace check-in en Aloha (o al día
 * siguiente de su llegada si no lo hizo, doc 26 §5.6). Recepción manda la solicitud
 * (doc 19 §9.45); los demás cargos emiten directo. El monto nunca lo
 * escribe nadie: sale de Aloha, leído de nuevo justo antes de boletear, y de
 * los pagos que registró recepción (§7.1). La
 * excepción es la reserva en otra moneda (doc 26 §4.3): los pesos cobrados
 * los escribe quien emite.
 */
@Injectable()
export class BoletasDeAlohaService {
  constructor(
    private readonly reservas: ReservasDeAlohaRepository,
    private readonly cliente: AlohaClient,
    private readonly boleteado: BoleteadoDeAlohaRepository,
    private readonly boletas: BoletasService,
    private readonly facturas: FacturasService,
    private readonly solicitudes: SolicitudesService,
    private readonly caja: CajaRepository,
    private readonly logger: PinoLogger,
    // Doc 26 §7: con qué pagó, si recepción ya lo registró.
    @Optional() private readonly cobros?: CobrosRepository,
    // Doc 26 §7.5: el débito o crédito elegido marca la tarjeta de Aloha.
    @Optional() private readonly entrada?: EntradaAutomaticaService,
  ) {
    this.logger.setContext(BoletasDeAlohaService.name);
  }

  async porBoletear(companyId: number) {
    const hoy = hoyEnChile();
    const desde = desdeDePorBoletear();
    const reservas = await this.reservas.candidatas(companyId, desde);
    const boleteado = await this.boleteado.deLasReservas(
      companyId,
      reservas.map((r) => r.reserva_id),
    );
    const pagos =
      (await this.cobros?.pagos(
        companyId,
        reservas.map((r) => r.reserva_id),
      )) ?? [];
    const filas = filasPorBoletear(
      reservas.map((r) => conLoRegistrado(r, pagos)),
      boleteado,
      hoy,
    );
    const canalDe = new Map(reservas.map((r) => [r.reserva_id, r.canal]));
    return {
      conectado: this.cliente.conectado,
      reservas: filas.map((f) => ({
        ...f,
        canal_nombre: nombreDelCanalSi(canalDe.get(f.reserva_id)),
        medio_cobrado: medioCobrado(
          pagos.filter((p) => p.reserva_id === f.reserva_id),
        ),
      })),
    };
  }

  /**
   * Doc 19 §9.81 (Felipe, 09-12-2026): para la reserva sin correo, el
   * teléfono del huésped, leído de Aloha en el momento (sin guardarlo: no
   * hay columna y no vale una migración). Se lee solo si la reserva es de
   * la empresa de la sesión. Si Aloha no responde o no lo tiene, nulo: es
   * una ayuda, nunca corta la emisión.
   */
  async contacto(companyId: number, reservaId: string) {
    if (!(await this.reservas.una(companyId, reservaId)))
      throw new NotFoundException('Esa reserva de Aloha no está en Eventia');
    if (!this.cliente.conectado) return { telefono: null, correo: null };
    try {
      const r = await this.cliente.reserva(reservaId);
      const limpio = (x: string | null | undefined) =>
        (x ?? '').trim().slice(0, 200) || null;
      return {
        telefono: limpio(r.guest?.phone) ?? limpio(r.contact_phone),
        correo:
          limpio(r.guest?.email)?.toLowerCase() ??
          limpio(r.contact_email)?.toLowerCase() ??
          null,
      };
    } catch (error) {
      this.logger.warn(
        `contacto de la reserva ${reservaId}: ${error instanceof Error ? error.message : String(error)}`,
      );
      return { telefono: null, correo: null };
    }
  }

  /** La reserva con lo que registró recepción (doc 26 §7.1): la lista y el
   *  documento salen de la misma cuenta. */
  private async conSusPagos(companyId: number, r: ReservaDeAloha) {
    const pagos = (await this.cobros?.pagos(companyId, [r.reserva_id])) ?? [];
    return { reserva: conLoRegistrado(r, pagos), pagos };
  }

  /** Los pesos del documento: lo pagado menos lo boleteado; en
   *  otra moneda (doc 26 §4.3), los que escribió quien emite. */
  private montoDe(
    reserva: ReservaDeAloha,
    b: BoleteadoDeLaReserva,
    escrito: number | undefined,
  ): number {
    const otra = enOtraMoneda(reserva);
    const pesos = otra ? 0 : porBoletearDe(reserva.pagado, b.monto);
    if (otra ? !faltaEnOtraMoneda(reserva, b) : pesos <= 0)
      throw new BadRequestException('Esta reserva no tiene nada por boletear');
    if (!otra) return pesos;
    const problema = problemaDelMonto(reserva, escrito, b.monto);
    if (problema) throw new BadRequestException(problema);
    return escrito as number;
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
    const leida = await this.reservas.una(companyId, reservaId);
    if (!leida) throw new NotFoundException('Esa reserva de Aloha no está');
    const { reserva, pagos } = await this.conSusPagos(companyId, leida);
    const b = conLoDeFuera(
      reserva,
      (await this.boleteado.deLasReservas(companyId, [reservaId])).get(
        reservaId,
      ),
    );
    if (b.enCamino)
      throw new ConflictException(
        'Esta reserva ya tiene una boleta en camino: espera que se apruebe o se rechace.',
      );
    const monto = this.montoDe(reserva, b, dto.monto);
    // §7.3: cada extra en su línea, y el resto es alojamiento.
    const lineas = lineasDeLaReserva(
      reserva,
      monto,
      conceptosSinDocumento(pagos, reservaId, b.ultimo),
      b.monto,
    );
    await this.entrada?.marcarLasDeLaReserva(
      companyId,
      reservaId,
      dto.medio_de_pago,
    );
    if (dto.tipo === 'factura')
      return this.facturar(user, reserva, monto, dto, lineas);

    const pedido = {
      lineas,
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

  /**
   * «YA ESTÁ BOLETEADA» (doc 26 §4.2; Felipe, 01-12-2026). Lo que falta por
   * boletear de la reserva se da por boleteado fuera de Eventia y sale de
   * «Cabañas»; si después pagan más, aparece solo la diferencia. Nunca
   * recepción: sacaría una venta de la lista sin documento.
   */
  async yaBoleteada(user: User, reservaId: string, montoEscrito?: number) {
    recepcionSolicita(user);
    const companyId = user.company_id;
    const guardada = await this.reservas.una(companyId, reservaId);
    if (!guardada)
      throw new NotFoundException('Esa reserva de Aloha no está en Eventia');
    const { reserva } = await this.conSusPagos(companyId, guardada);
    const b = conLoDeFuera(
      reserva,
      (await this.boleteado.deLasReservas(companyId, [reservaId])).get(
        reservaId,
      ),
    );
    if (b.enCamino)
      throw new ConflictException(
        'Esta reserva tiene un documento en camino: espera que se apruebe o se rechace.',
      );
    const monto = this.montoDe(reserva, b, montoEscrito);
    await this.reservas.boleteadoFuera(
      companyId,
      reservaId,
      (reserva.boleteado_fuera ?? 0) + monto,
      (user.full_name ?? '').trim().slice(0, 60) || null,
    );
    this.logger.info(
      `reserva de Aloha ${reserva.codigo ?? reservaId}: ${monto} dado por boleteado fuera de Eventia`,
    );
    return { boleteado_fuera: monto };
  }

  /**
   * Doc 26 §4.1 (Felipe, 01-12-2026): la factura de la reserva. Aloha no
   * tiene los datos de facturación: los pone quien emite (el RUT llena el
   * resto, como en «Nuevo DTE»). Al contado, con la misma línea y el mismo
   * monto con IVA de la boleta, y con la marca de la reserva.
   */
  private async facturar(
    user: User,
    reserva: Parameters<typeof facturaDeLaReserva>[0],
    monto: number,
    dto: BoletaDeAlohaDto,
    lineas: LineaDeDetalle[],
  ) {
    if (!dto.receptor?.rut?.trim() || !dto.receptor.razon_social?.trim())
      throw new BadRequestException(
        'Para la factura faltan el RUT y la razón social',
      );
    const pedido = facturaDeLaReserva(reserva, monto, {
      receptor: dto.receptor,
      correo: correoLimpio(dto.correo),
      medioDePago: dto.medio_de_pago,
      lineas,
    });
    this.logger.info(
      `factura de la reserva de Aloha ${reserva.codigo ?? reserva.reserva_id} por ${monto}`,
    );
    if (user.role === UserRole.RECEPCION)
      return {
        solicitud: await this.solicitudes.solicitarFactura(user, pedido),
      };
    recepcionSolicita(user);
    const documento = await this.facturas.emitirPedida(
      user,
      normalizada(pedido),
      await turnoParaEmitir(user, this.caja),
    );
    return {
      factura: {
        id: documento.id,
        folio: documento.folio,
        estado: documento.estado,
      },
      aviso: null,
    };
  }
}
