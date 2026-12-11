import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import {
  CreateOverflowTransactionDto,
  RectificarPagoDto,
} from '../dto/create-overflow-transaction.dto';
import {
  LoQueSobraService,
  type SobraDeLaVarita,
} from '../ordenar/lo-que-sobra.service';
import { PaymentsService } from '../payments.service';

/**
 * PAGARON DE MÁS AL REGISTRAR UN PAGO (Felipe, 11-12-2026, caso 353,
 * sprint 2; doc 14 §Ordenar pagos, «Pagaron de más»).
 *
 * «Registrar pago», a mano o con lo que leyó BelIA del comprobante, anota
 * lo que llegó al banco aunque pase el saldo, también con el evento ya
 * pagado completo. Lo que pasa del total se decide con la misma pregunta
 * de la varita, «¿Se devuelve al cliente o se cobró un adicional?», y con
 * la misma pieza (`LoQueSobraService`). Puede hacerlo quien registra pagos
 * (Felipe: «Quien registra pagos»), sin otro permiso.
 *
 * El pago se anota primero (la plata llegó) y después lo que sobra; si eso
 * falla, el pago queda, la pantalla lo dice y la varita lo vuelve a pedir.
 */
@Injectable()
export class SobranteAlRegistrarService {
  constructor(
    private readonly payments: PaymentsService,
    private readonly loQueSobra: LoQueSobraService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(SobranteAlRegistrarService.name);
  }

  /** Lo que sobraría con este monto (la pantalla lo pide antes). */
  async cuantoSobra(
    quotationId: string,
    monto: number,
    companyId: number,
  ): Promise<SobraDeLaVarita> {
    const { cuesta, sobra } = await this.payments.cuantoPasaDelTotal(
      quotationId,
      companyId,
      monto,
    );
    if (sobra <= 0) {
      return {
        transferido: cuesta + sobra,
        cuesta,
        sobra: 0,
        yaReembolsado: 0,
        yaAdicional: 0,
        porDecidir: 0,
      };
    }
    return this.loQueSobra.calcular(sobra, cuesta, companyId, quotationId);
  }

  /** Registra el pago y, si pasa del total, anota lo que se decidió. Con
   *  el candado del evento (migración 243): un envío a la vez. */
  registrar(
    dto: CreateOverflowTransactionDto,
    companyId: number,
    registradoPor?: string,
  ) {
    return this.payments.conCandado(
      dto.quotation_id,
      companyId,
      'registrar',
      () => this.registrarSinCandado(dto, companyId, registradoPor),
    );
  }

  private async registrarSinCandado(
    dto: CreateOverflowTransactionDto,
    companyId: number,
    registradoPor?: string,
  ) {
    const { sobrante, ...pago } = dto;
    const sobra = await this.cuantoSobra(
      dto.quotation_id,
      dto.amount,
      companyId,
    );
    if (sobra.porDecidir > 0 && !sobrante) {
      throw new BadRequestException(
        `Con este pago sobran $${sobra.porDecidir.toLocaleString('es-CL')}: elige si se devuelven al cliente o si se cobró un adicional.`,
      );
    }
    if (sobrante && sobrante.monto !== sobra.porDecidir) {
      throw new ConflictException(
        'Lo que sobra cambió mientras registrabas: vuelve a revisar el monto.',
      );
    }
    const pasaDelTotal = sobra.transferido > sobra.cuesta;
    const resultado = await this.payments.createOverflowPaymentTransaction(
      pago,
      companyId,
      registradoPor,
      pasaDelTotal,
    );
    if (!sobrante || sobra.porDecidir === 0) return resultado;

    const frase = await this.loQueSobra.decidir(
      sobrante,
      sobra.porDecidir,
      { registro: true, registradoPor },
      companyId,
      dto.quotation_id,
    );
    this.logger.info(`registro con sobrante ${dto.quotation_id}: ${frase}`);
    return { ...resultado, sobrante: frase };
  }

  /**
   * RECTIFICAR UN PAGO (Felipe, 11-12-2026, falla del 496). Con el monto
   * igual (cambiar el medio, la fecha, la nota o cargar el comprobante) se
   * guarda sin tope. Si el monto sube y pasa el saldo, la misma pregunta y
   * la misma pieza que «Registrar pago»: sin decidir no se guarda. Con el
   * mismo candado del evento.
   */
  async rectificar(
    paymentTransactionId: number,
    dto: RectificarPagoDto,
    companyId: number,
    registradoPor?: string,
  ) {
    const pago = await this.payments.pagoARectificar(
      paymentTransactionId,
      companyId,
    );
    return this.payments.conCandado(
      pago.quotationId,
      companyId,
      'registrar',
      () =>
        this.rectificarSinCandado(
          paymentTransactionId,
          dto,
          pago,
          companyId,
          registradoPor,
        ),
    );
  }

  private async rectificarSinCandado(
    paymentTransactionId: number,
    dto: RectificarPagoDto,
    pago: { quotationId: string; monto: number },
    companyId: number,
    registradoPor?: string,
  ) {
    const { sobrante, ...cambios } = dto;
    const nuevo =
      cambios.amount !== undefined
        ? Math.round(Number(cambios.amount))
        : pago.monto;
    const sube = nuevo - pago.monto;
    if (sube <= 0) {
      return this.payments.updatePaymentTransaction(
        paymentTransactionId,
        cambios,
        companyId,
      );
    }
    const sobra = await this.cuantoSobra(pago.quotationId, sube, companyId);
    if (sobra.porDecidir > 0 && !sobrante) {
      throw new BadRequestException(
        `Con este monto sobran $${sobra.porDecidir.toLocaleString('es-CL')}: elige si se devuelven al cliente o si se cobró un adicional.`,
      );
    }
    if (sobrante && sobrante.monto !== sobra.porDecidir) {
      throw new ConflictException(
        'Lo que sobra cambió mientras rectificabas: vuelve a revisar el monto.',
      );
    }
    const resultado = await this.payments.updatePaymentTransaction(
      paymentTransactionId,
      cambios,
      companyId,
    );
    if (!sobrante || sobra.porDecidir === 0) return resultado;
    const frase = await this.loQueSobra.decidir(
      sobrante,
      sobra.porDecidir,
      { registro: true, registradoPor },
      companyId,
      pago.quotationId,
    );
    // Lo decidido ya es plata fuera de las cuotas: el llenado la deja aparte.
    await this.payments.rellenarCuotas(pago.quotationId, companyId);
    this.logger.info(`rectificar con sobrante ${pago.quotationId}: ${frase}`);
    return { ...resultado, sobrante: frase };
  }
}
