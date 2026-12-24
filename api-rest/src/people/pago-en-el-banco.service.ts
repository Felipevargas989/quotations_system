import { BadRequestException, Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import type {
  PagoDto,
  PersonasDeLaNominaDto,
  SeleccionEnElBancoDto,
} from './dto/etapas.dto';
import { PagoEnElBancoRepository } from './pago-en-el-banco.repository';
import { PeopleRepository } from './people.repository';
import {
  aQuienAprobar,
  aQuienSeleccionar,
  cambiosDelPago,
} from './utils/seleccion-del-banco';

/**
 * EL PAGO SIGUE AL BANCO (doc 10 §22, 05-12-2026).
 *
 * Felipe carga las transferencias en Santander Office Banking, recorre
 * «Pagar una a una» seleccionando cada una y aprueba hasta 20 por vez con
 * Santander Pass. Eventia acompaña los dos tiempos:
 *   · «Seleccionada en el banco»: la persona queda seleccionada, NO pagada;
 *   · «Pagos procesados»: las seleccionadas pasan a pagadas de una vez,
 *     con `paid_at` = la hora de la aprobación (el mes del panel de caja);
 *   · «Se cayó el banco» y «Quitar»: las seleccionadas vuelven a pendiente;
 *   · «Desmarcar» (a mano, desde la nómina abierta): una pagada vuelve a
 *     pendiente con `paid_at` nulo.
 *
 * Toda puerta pregunta primero si la nómina es de la empresa
 * (`findPayroll`): la llave de `payroll_people` no la incluye.
 */
@Injectable()
export class PagoEnElBancoService {
  constructor(
    private readonly people: PeopleRepository,
    private readonly repo: PagoEnElBancoRepository,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(PagoEnElBancoService.name);
  }

  private async pagosDe(payrollId: number, companyId: number) {
    await this.exigirVigente(payrollId, companyId);
    return this.people.findPagos(payrollId, companyId);
  }

  /** Una pestaña vieja no paga en una nómina reabierta (doc 10 §29). */
  private async exigirVigente(payrollId: number, companyId: number) {
    const nomina = await this.people.findPayroll(payrollId, companyId);
    if (nomina.reabierta_at) {
      throw new BadRequestException(
        'Esta nómina se reabrió: sus pagos volvieron a Liquidaciones por pagar',
      );
    }
  }

  async seleccionar(
    payrollId: number,
    dto: SeleccionEnElBancoDto,
    companyId: number,
  ) {
    const pagos = await this.pagosDe(payrollId, companyId);
    const ids = aQuienSeleccionar(pagos, dto.person_ids, dto.seleccionada);
    await this.repo.marcarSeleccion(
      companyId,
      payrollId,
      ids,
      dto.seleccionada ? new Date().toISOString() : null,
    );
    this.logger.info(
      `nomina ${payrollId}: ${ids.length} ${dto.seleccionada ? 'seleccionadas' : 'devueltas a pendiente'}`,
    );
    return { personas: ids.length };
  }

  async aprobar(
    payrollId: number,
    dto: PersonasDeLaNominaDto,
    companyId: number,
  ) {
    const pagos = await this.pagosDe(payrollId, companyId);
    const ids = aQuienAprobar(pagos, dto.person_ids);
    if (ids.length === 0) {
      throw new BadRequestException(
        'No hay nadie seleccionado en el banco para aprobar. Vuelve a abrir la nómina.',
      );
    }
    const paidAt = new Date().toISOString();
    const pagadas = await this.repo.aprobarSeleccionadas(
      companyId,
      payrollId,
      ids,
      paidAt,
    );
    this.logger.info(
      `nomina ${payrollId}: aprobadas en el banco ${pagadas.length} a las ${paidAt}`,
    );
    return { pagadas: pagadas.length, paid_at: paidAt };
  }

  /** Marcar o desmarcar a mano una persona (zona de riesgo 14). */
  async marcarPago(payrollId: number, dto: PagoDto, companyId: number) {
    await this.exigirVigente(payrollId, companyId);
    return this.people.upsertPago(
      companyId,
      payrollId,
      dto.person_id,
      cambiosDelPago(dto, new Date().toISOString()),
    );
  }
}
