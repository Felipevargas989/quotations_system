import { Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { UsoDeIaRepository } from './uso-de-ia.repository';

// LO QUE GASTA LA IA DONDE NO QUEDABA ANOTADO (01-12-2026, migración 228).
// «✨ Crear con IA», «✉ Generar seguimiento» y los correos que prepara BelIA
// calculaban el costo y lo perdían. Cada una llama a `anotar` apenas la IA
// contesta, haya servido la respuesta o no: lo gastado, gastado está.
//
// BelIA conversando sigue en `asistente_uso` (de ahí sale su cupo) y
// Oportunidades en sus tablas: esto es para lo demás.

/** Las funciones que anotan aquí. Una nueva se suma a esta lista. */
export type FuncionDeIa =
  | 'crear_cotizacion'
  | 'seguimiento'
  | 'envio_belia'
  | 'seguimiento_belia'
  // BelIA lee el comprobante de un pago (doc 20 §27 y doc 14, 10-12-2026).
  | 'leer_comprobante'
  // Cuáles correos esperan algo del equipo (doc 28 §46).
  | 'correos_por_resolver'
  // Qué contestó el cliente sobre su cotización (doc 28 §92).
  | 'respuesta_de_cotizacion'
  // Si un chat de una persona lo puede retomar Bela (doc 28 §103).
  | 'retomar_chat'
  // La respuesta sugerida a un cliente (doc 28 §18). Tiene su propio cupo.
  | 'atender_cliente';

export type UsoParaAnotar = {
  companyId: number | null | undefined;
  funcion: FuncionDeIa;
  modelo: string;
  quotationId?: string | null;
  uso: {
    entrada: number;
    salida: number;
    escrituraCache: number;
    lecturaCache: number;
  };
  costo: number | null;
  /** Desde cuándo se mide (Date.now() al partir). */
  inicio?: number;
};

@Injectable()
export class UsoDeIaService {
  constructor(
    private readonly repositorio: UsoDeIaRepository,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(UsoDeIaService.name);
  }

  /** Anota y nunca lanza: medir no puede botar el trabajo que se midió. No
   *  hace falta esperarla. Sin tokens (la IA no alcanzó a contestar) o sin
   *  empresa, no anota. */
  async anotar(u: UsoParaAnotar): Promise<void> {
    const { entrada, salida, escrituraCache, lecturaCache } = u.uso;
    if (!u.companyId) return;
    if (entrada + salida + escrituraCache + lecturaCache === 0) return;
    try {
      await this.repositorio.anotar({
        company_id: u.companyId,
        funcion: u.funcion,
        modelo: u.modelo,
        quotation_id: u.quotationId ?? null,
        tokens_entrada: entrada,
        tokens_salida: salida,
        tokens_cache_escrita: escrituraCache,
        tokens_cache_leida: lecturaCache,
        costo_usd: u.costo,
        segundos:
          u.inicio === undefined
            ? null
            : Math.round((Date.now() - u.inicio) / 1000),
      });
    } catch (e) {
      this.logger.warn(
        `no pude anotar el uso de IA (${u.funcion}): ${e instanceof Error ? e.message : String(e)}`,
      );
    }
  }
}
