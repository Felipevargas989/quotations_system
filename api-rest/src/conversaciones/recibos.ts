import type { PinoLogger } from 'nestjs-pino';
import type { ConversacionesRepository } from './conversaciones.repository';
import type { Recibo } from './meta/recibos';

/** Lo que espera a que la respuesta de Meta termine de guardarse. */
const ESPERA_MS = 4_000;

/** Entregado y leído (doc 28 §68). Corre aparte: es un dato de más, y nunca
 *  hace que Meta repita un aviso con mensajes. */
export class Recibos {
  constructor(
    private readonly repo: Pick<
      ConversacionesRepository,
      'canalDe' | 'anotarRecibo'
    >,
    private readonly logger: Pick<PinoLogger, 'warn'>,
    private readonly espera = ESPERA_MS,
  ) {}

  async anotar(recibos: Recibo[]): Promise<void> {
    for (const r of recibos) {
      try {
        const canal = await this.repo.canalDe(r.canal, r.cuenta);
        if (!canal?.activo) continue;
        if (await this.repo.anotarRecibo(canal, r)) continue;
        // El «entregado» puede ganarle al id del mensaje. Una sola vez más.
        await new Promise((listo) => setTimeout(listo, this.espera));
        await this.repo.anotarRecibo(canal, r);
      } catch (error) {
        this.logger.warn(`recibo sin anotar: ${(error as Error).message}`);
      }
    }
  }
}
