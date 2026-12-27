import { Injectable } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PinoLogger } from 'nestjs-pino';
import { mensajeDe } from 'src/logging/mensaje-de-error';
import { QuotationFollowupsService } from 'src/quotation-followups/quotation-followups.service';
import { fechaEnChile } from 'src/quotations/seguimiento/elegibles';
import { ConversacionesRepository } from '../conversaciones.repository';
import { comoSeNombra, esSeguimiento } from '../seguimiento/reglas';
import { SeguimientoPorWhatsappRepository } from '../seguimiento/seguimiento.repository';
import { esSimulado } from '../simulado';
import { AtiendeSolaService } from '../sola/atiende-sola.service';
import type { Canal } from '../tipos';
import { CierraSolaRepository, type Quieta } from './cierra-sola.repository';
import {
  DESPEDIDA_MS,
  queToca,
  recordatorio,
  RECUERDA_LA_CABANA,
  SILENCIO_MAXIMO_MS,
} from './que-toca';
import { SigueLibreService } from './sigue-libre.service';

export type Hizo = 'recordado' | 'cerrado';
const PASO_MS = 30 * 60_000;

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
    private readonly sigueLibre: SigueLibreService,
    private readonly cotizaciones: SeguimientoPorWhatsappRepository,
    private readonly bitacora: QuotationFollowupsService,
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

  /** En un ensayo: pasa el tiempo hasta lo próximo que haría el reloj. */
  async simular(empresa: number, chatId: number): Promise<Hizo | null> {
    const c = await this.repo.una(empresa, chatId);
    const canal = (await this.chats.canales(empresa)).find(
      (k) => k.id === c?.canal_id,
    );
    if (!c || canal?.tipo !== 'prueba') return null;
    for (let t = 0; t <= SILENCIO_MAXIMO_MS; t += PASO_MS) {
      const hizo = await this.uno(
        { ...canal, cierra_sola: true },
        c,
        Date.now() + t,
      );
      if (hizo) return hizo;
    }
    return null;
  }

  private async uno(
    canal: Canal,
    c: Quieta,
    ahora = Date.now(),
  ): Promise<Hizo | null> {
    const toca = queToca(canal, c, ahora);
    if (!toca) return null;
    const empresa = canal.company_id;
    if (toca !== 'recordar') {
      const cerrado = await this.repo.siSigueIgual(empresa, c, {
        estado: 'cerrada',
        sin_leer: 0,
        vuelve_a: null,
      });
      if (!cerrado) return null;
      await this.chats.anotarCierre(c.id, empresa, toca.cerrar, {
        id: null,
        nombre: 'Bela',
      });
      return 'cerrado';
    }
    const suya = await this.laCotizacion(empresa, c);
    const deSiempre = recordatorio(
      await this.chats.mensajes(c.id, empresa),
      c.etiquetas,
      suya && comoSeNombra(suya),
    );
    if (!deSiempre) return null;
    const texto =
      (deSiempre === RECUERDA_LA_CABANA &&
        (await this.sigueLibre.texto(empresa, c.id))) ||
      deSiempre;
    // Se marca antes de mandar: aunque falle, nunca salen dos.
    const marcado = await this.repo.siSigueIgual(empresa, c, {
      recordado_en: new Date().toISOString(),
    });
    if (!marcado) return null;
    const salio = await this.sola.escribir(empresa, c.id, texto);
    // Queda en su cotización; no cuenta como seguimiento ni mueve su fecha.
    if (salio && suya && !esSimulado(canal))
      await this.bitacora
        .crearComoBelia(empresa, {
          quotation_id: suya.id,
          note: 'Recordatorio de la cotización enviado en su chat de Comunicaciones.',
          tipo: 'otro',
          next_contact_date: null,
        })
        .catch((error: unknown) =>
          this.logger.warn(`sin la nota del recordatorio: ${mensajeDe(error)}`),
        );
    return 'recordado';
  }

  /** La que se le envió, si es una sola: con varias no se nombra ninguna. */
  private async laCotizacion(empresa: number, c: Quieta) {
    if (!c.etiquetas?.includes('cotizacion_enviada')) return null;
    const hoy = fechaEnChile();
    const vivas = (
      await this.cotizaciones.enviadasDelChat(empresa, c.id, c.client_id)
    ).filter((q) => esSeguimiento(q, hoy));
    return vivas.length === 1 ? vivas[0] : null;
  }
}
