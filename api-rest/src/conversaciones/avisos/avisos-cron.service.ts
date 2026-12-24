import { Injectable } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PinoLogger } from 'nestjs-pino';
import { mensajeDe } from 'src/logging/mensaje-de-error';
import { AvisosService } from './avisos.service';

/** El reloj de los avisos al equipo. Mira cada minuto quién espera, en vez
 *  de engancharse a cada lugar que pasa un chat a una persona. */
@Injectable()
export class AvisosCronService {
  private ocupado = false;

  constructor(
    private readonly avisos: AvisosService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(AvisosCronService.name);
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async revisar(): Promise<void> {
    if (this.ocupado) return;
    this.ocupado = true;
    try {
      await this.avisos.revisar();
    } catch (error) {
      this.logger.warn(`avisos al equipo: ${mensajeDe(error)}`);
    } finally {
      this.ocupado = false;
    }
  }
}
