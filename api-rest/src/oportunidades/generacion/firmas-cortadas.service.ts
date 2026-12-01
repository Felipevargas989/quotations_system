import { Injectable, type OnApplicationBootstrap } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { mensajeDe } from 'src/logging/mensaje-de-error';
import { ENCENDIDO } from '../analisis/comun';
import { GeneracionRepository } from './generacion.repository';
import { GeneracionService } from './generacion.service';

// LA FIRMA QUE CORTA UN REINICIO SE VUELVE A LANZAR SOLA (doc 17, decisión
// 146, 01-12, 3904-1131-COT26: un despliegue a las 14:31 cortó una firma a
// minutos del cierre). Firmar solo pega la imagen (Haiku) y no cambia el
// texto: repetirla es seguro. Aparte de `generacion.service.ts`, que llegó
// a las 800 líneas del portero.

/** Cuánto espera el motor recién encendido, y hasta qué antigüedad. */
const ESPERA_PARA_REINTENTAR_MS = 20_000;
const VENTANA_DE_REINTENTO_MS = 30 * 60_000;

@Injectable()
export class FirmasCortadasService implements OnApplicationBootstrap {
  constructor(
    private readonly repo: GeneracionRepository,
    private readonly generacion: GeneracionService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(FirmasCortadasService.name);
  }

  onApplicationBootstrap(): void {
    if (process.env.NODE_ENV === 'test') return;
    setTimeout(() => {
      void this.reintentar().catch((e: unknown) =>
        this.logger.warn(`reintentar firmas cortadas: ${mensajeDe(e)}`),
      );
    }, ESPERA_PARA_REINTENTAR_MS);
  }

  /** Relanza una vez cada firma «procesando» de antes del encendido, de
   *  los últimos 30 minutos. Devuelve cuántas relanzó. */
  async reintentar(ahora = new Date()): Promise<number> {
    const desde = new Date(
      ahora.getTime() - VENTANA_DE_REINTENTO_MS,
    ).toISOString();
    const cortadas = await this.repo.firmasCortadas(desde, ENCENDIDO);
    let reintentadas = 0;
    for (const f of cortadas) {
      const ids = Array.isArray(f.parametros?.adjuntos)
        ? (f.parametros.adjuntos as unknown[]).filter(
            (x): x is number => typeof x === 'number',
          )
        : [];
      const cuenta = f.pedido_por
        ? await this.repo.cuentaDelPerfil(f.pedido_por)
        : null;
      if (ids.length === 0 || !cuenta) continue;
      if (!(await this.repo.tomarLaFirmaCortada(f.company_id, f.id))) continue;
      try {
        await this.generacion.firmar(
          f.company_id,
          cuenta,
          f.oportunidad_id,
          ids,
        );
        reintentadas += 1;
        this.logger.info(
          `firma ${f.id} cortada por un reinicio: se volvió a lanzar (oportunidad ${f.oportunidad_id})`,
        );
      } catch (e) {
        this.logger.warn(
          `firma ${f.id} cortada por un reinicio: no se pudo relanzar: ${mensajeDe(e)}`,
        );
      }
    }
    return reintentadas;
  }
}
