import { Injectable } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PinoLogger } from 'nestjs-pino';
import { mensajeDe } from 'src/logging/mensaje-de-error';
import { CopiasEnElEventoService } from './copias-en-el-evento.service';

/**
 * EL RELOJ DE LAS COPIAS EN EL EVENTO (doc 19 §9.64): cada hora, a los 25
 * minutos, completa en su evento lo emitido que no está. Como todos los
 * relojes de la casa, corre SOLO en producción (ScheduleModule condicionado
 * a NODE_ENV en app.module); en el laboratorio no corre.
 */
@Injectable()
export class CopiasEnElEventoCronService {
  constructor(
    private readonly copias: CopiasEnElEventoService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(CopiasEnElEventoCronService.name);
  }

  @Cron('25 * * * *', { timeZone: 'America/Santiago' })
  async repasar() {
    try {
      await this.copias.repasar();
    } catch (e) {
      this.logger.error(`el repaso de las copias tropezó: ${mensajeDe(e)}`);
    }
  }
}
