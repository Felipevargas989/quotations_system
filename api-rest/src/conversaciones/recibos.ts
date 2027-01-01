import type { PinoLogger } from 'nestjs-pino';
import type { AvisosService } from './avisos/avisos.service';
import { ContestadoDesdeMeta } from './contestado-desde-meta';
import type {
  Canal,
  ConversacionesRepository,
} from './conversaciones.repository';
import type { MensajeQueLlega } from './meta/entrada';
import { recibosDelAviso, type Recibo } from './meta/recibos';
import { salidasDeWhatsapp } from './meta/whatsapp';

/** Lo que espera a que la respuesta de Meta termine de guardarse. */
const ESPERA_MS = 4_000;

/** Entregado y leído (doc 28 §68). Corre aparte: es un dato de más, y nunca
 *  hace que Meta repita un aviso con mensajes. */
export class Recibos {
  constructor(
    private readonly repo: ConversacionesRepository,
    private readonly logger: Pick<PinoLogger, 'warn'>,
    avisos: Pick<AvisosService, 'esElEquipo'>,
    private readonly espera = ESPERA_MS,
  ) {
    this.desdeMeta = new ContestadoDesdeMeta(repo, avisos, logger);
  }

  private readonly desdeMeta: ContestadoDesdeMeta;

  /** Lo que un aviso de Meta cuenta de los mensajes que ya salieron. */
  async alLlegar(cuerpo: unknown): Promise<void> {
    await Promise.all([
      this.anotar(recibosDelAviso(cuerpo)),
      this.desdeMeta.marcar(salidasDeWhatsapp(cuerpo)),
    ]);
  }

  completar(canal: Canal, m: MensajeQueLlega): Promise<boolean> {
    return this.desdeMeta.completar(canal, m);
  }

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
