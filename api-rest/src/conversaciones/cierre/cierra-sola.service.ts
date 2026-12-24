import { Injectable } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PinoLogger } from 'nestjs-pino';
import { mensajeDe } from 'src/logging/mensaje-de-error';
import { ConversacionesRepository } from '../conversaciones.repository';
import { AtiendeSolaService } from '../sola/atiende-sola.service';
import type { Canal } from '../tipos';
import { CierraSolaRepository, type Quieta } from './cierra-sola.repository';
import { DESPEDIDA_MS, queToca, recordatorio } from './que-toca';

/**
 * LOS CHATS SE CIERRAN SOLOS (doc 28 §51). Al que no contestó le escribe una
 * sola vez y, si sigue callado, cierra. Un cierre no pierde nada: si el
 * cliente vuelve a escribir, el chat se reabre.
 */
@Injectable()
export class CierraSolaService {
  private ocupado = false;

  constructor(
    private readonly repo: CierraSolaRepository,
    private readonly chats: ConversacionesRepository,
    private readonly sola: AtiendeSolaService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(CierraSolaService.name);
  }

  @Cron(CronExpression.EVERY_5_MINUTES)
  async revisar(): Promise<void> {
    if (this.ocupado) return;
    this.ocupado = true;
    try {
      // Uno que falla no frena a los demás.
      for (const canal of await this.repo.canales())
        for (const c of await this.repo.quietas(
          canal,
          new Date(Date.now() - DESPEDIDA_MS),
        ))
          await this.uno(canal, c).catch((error: unknown) =>
            this.logger.warn(
              `cierre solo del chat ${c.id}: ${mensajeDe(error)}`,
            ),
          );
    } catch (error) {
      this.logger.warn(`cierre solo: ${mensajeDe(error)}`);
    } finally {
      this.ocupado = false;
    }
  }

  private async uno(canal: Canal, c: Quieta): Promise<void> {
    const toca = queToca(canal, c);
    if (!toca) return;
    const empresa = canal.company_id;
    if (toca !== 'recordar') {
      const cerrado = await this.repo.siSigueIgual(empresa, c, {
        estado: 'cerrada',
        sin_leer: 0,
        vuelve_a: null,
      });
      if (cerrado)
        await this.chats.anotarCierre(c.id, empresa, toca.cerrar, {
          id: null,
          nombre: 'BelIA',
        });
      return;
    }
    const texto = recordatorio(
      await this.chats.mensajes(c.id, empresa),
      c.etiquetas,
    );
    if (!texto) return;
    // Se marca antes de mandar: aunque falle, nunca salen dos.
    const marcado = await this.repo.siSigueIgual(empresa, c, {
      recordado_en: new Date().toISOString(),
    });
    if (marcado) await this.sola.escribir(empresa, c.id, texto);
  }
}
