import { Injectable } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PinoLogger } from 'nestjs-pino';
import { mensajeDe } from 'src/logging/mensaje-de-error';
import { NominaSiiService } from './nomina-sii.service';

/**
 * LA NÓMINA DEL SII SE PONE AL DÍA SOLA (doc 19 §9.79; Felipe, 09-12-2026:
 * *"eso debería ser una tarea cada 6 meses, cada 3 meses que se
 * actualice"*). El día 1 de enero, abril, julio y octubre a las 05:00 de
 * Chile mira si sii.cl publicó una nómina después de la última carga y,
 * solo entonces, la carga (la misma carga de siempre, que escribe solo lo
 * que cambió).
 *
 * APAGADA salvo que el motor tenga `NOMINA_SII_AUTOMATICA=si`: prenderla en
 * producción es decisión de Felipe, con el disco revisado. Los relojes de la
 * casa corren solo con `NODE_ENV=production`.
 */
@Injectable()
export class NominaSiiCronService {
  constructor(
    private readonly nomina: NominaSiiService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(NominaSiiCronService.name);
  }

  @Cron('0 5 1 1,4,7,10 *', { timeZone: 'America/Santiago' })
  async ponerAlDia(): Promise<'apagada' | 'sin cambios' | 'cargando'> {
    if (process.env.NOMINA_SII_AUTOMATICA !== 'si') return 'apagada';
    try {
      if (!(await this.nomina.hayNominaNueva())) {
        this.logger.info('nómina del SII: sii.cl no publicó nada nuevo');
        return 'sin cambios';
      }
      await this.nomina.cargar({ id: null, nombre: 'Tarea programada' });
      return 'cargando';
    } catch (error) {
      this.logger.error(
        `la nómina del SII no se puso al día: ${mensajeDe(error)}`,
      );
      return 'sin cambios';
    }
  }
}
