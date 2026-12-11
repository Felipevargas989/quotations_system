import { BadRequestException, Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { mensajeDe } from 'src/logging/mensaje-de-error';
import { RefundsService } from 'src/refunds/refunds.service';
import { pesos } from '../cuotas-que-se-llenan';
import { faltaLaMigracion } from '../falta-la-migracion';
import { OrdenarPagosRepository } from './ordenar-pagos.repository';

/**
 * PAGARON DE MÁS (Felipe, 10-12-2026, caso 353; doc 14 §Ordenar pagos).
 * Cuando los comprobantes suman más que el evento, la varita deja las
 * cuotas en el total y pregunta qué se hace con lo que sobra: se devuelve
 * (un reembolso de la tabla `refunds` de siempre, pendiente o ya devuelto)
 * o se cobró un adicional (anotado en la foto del orden, migración 241).
 * Esta pieza calcula lo que queda por decidir y aplica lo decidido.
 *
 * Sprint 2 (Felipe, 11-12-2026): la misma pieza la usa «Registrar pago»
 * (`SobranteAlRegistrarService`), a mano o con lo que leyó BelIA. Ahí no
 * hay foto: el adicional va a `adicionales_cobrados` (migración 242).
 */

/** Dónde se decidió: en la varita (con su foto) o al registrar un pago. */
export type DondeSeDecide =
  | { fotoId: number }
  | { registro: true; registradoPor?: string };

/** Lo que dicen los comprobantes contra lo que cuesta el evento. */
export interface SobraDeLaVarita {
  transferido: number;
  cuesta: number;
  sobra: number;
  yaReembolsado: number;
  yaAdicional: number;
  /** Lo que sobra y todavía no es reembolso ni adicional cobrado. */
  porDecidir: number;
}

/** Qué se hace con lo que sobra (caso 353), lo que eligió la persona. */
export interface DecisionDelSobrante {
  /** El monto que mostró la propuesta: si cambió, 409. */
  monto: number;
  /** «Se devuelve al cliente» o «Se cobró un adicional». */
  destino: 'reembolso' | 'adicional';
  /** «¿Ya se le devolvió?» Sí: la fecha y el medio de la devolución. */
  devuelto?: { fecha: string; medio: string } | null;
}

const clp = (n: number) => `$${n.toLocaleString('es-CL')}`;
const ddmm = (dia: string) => dia.split('-').reverse().join('-');

@Injectable()
export class LoQueSobraService {
  constructor(
    private readonly repo: OrdenarPagosRepository,
    private readonly refunds: RefundsService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(LoQueSobraService.name);
  }

  /**
   * Lo que sobra (caso 353): lo pagado por sobre el total, menos lo que ya
   * es reembolso (pendiente o devuelto) y lo que ya se dijo que era un
   * adicional cobrado. Lo que queda es lo que «Sí, ordenar» pide decidir.
   */
  async calcular(
    sobra: number,
    cuesta: number,
    companyId: number,
    quotationId: string,
  ): Promise<SobraDeLaVarita> {
    const reembolsos = await this.refunds.findByQuotation(
      companyId,
      quotationId,
    );
    const yaReembolsado = reembolsos.reduce(
      (s, r) => s + pesos(r.amount as number | string),
      0,
    );
    let yaAdicional = 0;
    try {
      yaAdicional += await this.repo.adicionalCobrado(companyId, quotationId);
    } catch (error) {
      // Sin la migración 241 todavía no hay adicionales anotados; cualquier
      // otro error corta (mejora 4 de la revisión del 11-12-2026).
      if (!faltaLaMigracion(error)) throw error;
      this.logger.warn(`adicional cobrado: ${mensajeDe(error)}`);
    }
    try {
      yaAdicional += await this.repo.adicionalDelRegistro(
        companyId,
        quotationId,
      );
    } catch (error) {
      // Sin la migración 242 todavía no hay adicionales del registro.
      if (!faltaLaMigracion(error)) throw error;
      this.logger.warn(`adicional del registro: ${mensajeDe(error)}`);
    }
    return {
      transferido: cuesta + sobra,
      cuesta,
      sobra,
      yaReembolsado,
      yaAdicional,
      porDecidir: Math.max(0, sobra - yaReembolsado - yaAdicional),
    };
  }

  /** El reembolso o el adicional; devuelve la frase para la bitácora. */
  async decidir(
    decision: DecisionDelSobrante,
    monto: number,
    donde: DondeSeDecide,
    companyId: number,
    quotationId: string,
  ): Promise<string> {
    const enLaVarita = 'fotoId' in donde;
    try {
      if (decision.destino === 'adicional') {
        if ('fotoId' in donde) {
          await this.repo.anotarAdicional(companyId, donde.fotoId, monto);
        } else {
          await this.repo.anotarAdicionalDelRegistro(
            companyId,
            quotationId,
            monto,
            donde.registradoPor,
          );
        }
        return `${clp(monto)} quedaron como un adicional cobrado`;
      }
      await this.refunds.create({ quotation_id: quotationId, amount: monto });
      if (!decision.devuelto) {
        return `nace un reembolso de ${clp(monto)} por devolver al cliente`;
      }
      await this.refunds.registrar(companyId, quotationId, {
        amount: monto,
        refund_date: decision.devuelto.fecha,
        payment_method: decision.devuelto.medio,
        notes: enLaVarita
          ? 'Devuelto al cliente: lo anotó la varita «Ordenar pagos».'
          : 'Devuelto al cliente: lo anotó «Registrar pago».',
      });
      return `el reembolso de ${clp(monto)} quedó devuelto el ${ddmm(decision.devuelto.fecha)}`;
    } catch (error) {
      this.logger.error(
        { err: error, quotationId },
        'No se pudo anotar lo que sobra',
      );
      throw new BadRequestException(
        enLaVarita
          ? `Ordené los pagos, pero no pude anotar los ${clp(monto)} que sobran. Vuelve a apretar la varita para anotarlos.`
          : `Registré el pago, pero no pude anotar los ${clp(monto)} que sobran. Aprieta la varita «Ordenar pagos» para anotarlos.`,
      );
    }
  }
}
