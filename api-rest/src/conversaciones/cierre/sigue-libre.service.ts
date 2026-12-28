import { Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { EstadiasDeAlohaService } from 'src/aloha/estadias.service';
import { mensajeDe } from 'src/logging/mensaje-de-error';
import { hoyEnChile } from 'src/oportunidades/analisis/comun';
import { SugerenciasRepository } from '../sugerencias/sugerencias.repository';
import { recuerdaQueSigueLibre } from './que-toca';

/**
 * «SIGUE LIBRE» (doc 28 §85). El recordatorio con la cabaña y las fechas en que
 * quedó la conversación, solo si Aloha dice en ese momento que se puede vender
 * la de su tamaño. Con cualquier duda, null: sale el recordatorio de siempre.
 */
@Injectable()
export class SigueLibreService {
  constructor(
    private readonly sugerencias: SugerenciasRepository,
    private readonly estadias: EstadiasDeAlohaService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(SigueLibreService.name);
  }

  async texto(companyId: number, chatId: number): Promise<string | null> {
    try {
      const e = await this.sugerencias.estadiaDe(companyId, chatId);
      const hoy = hoyEnChile();
      if (!e || e.llegada <= hoy) return null;
      const r = await this.estadias.ver(
        companyId,
        e.llegada,
        e.salida,
        e.personas,
        hoy,
      );
      // Con aviso no es la suya: es más grande, no queda o no trae valor.
      if (!('cabanas' in r) || r.aviso) return null;
      for (const { cabana, opciones } of r.cabanas) {
        // El valor que se dice es el de solo desayuno.
        const total = opciones.find(
          (o) => o.total && !/almuerzo/i.test(o.tarifa),
        )?.total;
        if (total)
          return recuerdaQueSigueLibre(cabana, e.llegada, e.salida, total);
      }
      return null;
    } catch (error) {
      this.logger.warn(
        `sin mirar si sigue libre, chat ${chatId}: ${mensajeDe(error)}`,
      );
      return null;
    }
  }
}
