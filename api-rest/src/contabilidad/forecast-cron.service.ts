import { Injectable } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PinoLogger } from 'nestjs-pino';
import { mensajeDe } from 'src/logging/mensaje-de-error';
import { ForecastService } from './forecast.service';

/** Cada madrugada, el forecast con lo cerrado del día anterior (doc 29
 *  §3.1). Los relojes de la casa corren solo con `NODE_ENV=production`. */
@Injectable()
export class ForecastCronService {
  constructor(
    private readonly forecast: ForecastService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(ForecastCronService.name);
  }

  @Cron('30 5 * * *', { timeZone: 'America/Santiago' })
  async cadaDia(): Promise<void> {
    try {
      for (const id of await this.forecast.empresas())
        await this.forecast.alDia(id, true);
    } catch (error) {
      this.logger.error(`el forecast no se puso al día: ${mensajeDe(error)}`);
    }
  }
}
