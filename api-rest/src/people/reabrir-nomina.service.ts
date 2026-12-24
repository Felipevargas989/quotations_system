import { BadRequestException, Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import type { User } from 'src/users/entities/user.entity';
import { PagoEnElBancoRepository } from './pago-en-el-banco.repository';
import { PeopleRepository } from './people.repository';
import { porQueNoSeReabre } from './utils/reabrir-nomina';

/**
 * REABRIR UNA NÓMINA QUE NO SE CARGÓ AL BANCO (doc 10 §29, 23-12-2026).
 *
 * Sus liquidaciones vuelven a «Liquidaciones por pagar» y la nómina queda
 * como registro: quién la reabrió, cuándo, cuánta gente y cuánta plata.
 * Solo si nadie está pagado ni seleccionado en el banco. La base repite la
 * regla y lo hace todo o nada (`reabrir_nomina`, migración 269).
 */
@Injectable()
export class ReabrirNominaService {
  constructor(
    private readonly people: PeopleRepository,
    private readonly repo: PagoEnElBancoRepository,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(ReabrirNominaService.name);
  }

  async reabrir(
    payrollId: number,
    user: Pick<User, 'id' | 'company_id' | 'full_name' | 'email'>,
  ) {
    const nomina = await this.people.findPayroll(payrollId, user.company_id);
    const pagos = await this.people.findPagos(payrollId, user.company_id);
    const motivo = porQueNoSeReabre(nomina, pagos);
    if (motivo) throw new BadRequestException(motivo);
    const r = await this.repo.reabrirNomina(user.company_id, payrollId, {
      id: user.id,
      nombre: user.full_name?.trim() || user.email,
    });
    this.logger.info(
      `nomina ${payrollId}: reabierta por el usuario ${user.id}, ${r.personas} personas`,
    );
    return r;
  }
}
