import Anthropic from '@anthropic-ai/sdk';
import { jsonSchemaOutputFormat } from '@anthropic-ai/sdk/helpers/json-schema';
import { Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import {
  EstadiasDeAlohaService,
  type RespuestaDeEstadia,
} from 'src/aloha/estadias.service';
import { inicioDelDiaEnChile } from 'src/asistente/herramientas/comun';
import { cerebroPara, sabeAtender } from 'src/cerebro/cerebro';
import { mensajeDe } from 'src/logging/mensaje-de-error';
import {
  costoDelUso,
  hoyEnChile,
  MODELO_SONNET,
  usoDeLaRespuesta,
} from 'src/oportunidades/analisis/comun';
import type { User } from 'src/users/entities/user.entity';
import { UsoDeIaService } from 'src/uso-de-ia/uso-de-ia.service';
import {
  ConversacionesRepository,
  type Canal,
  type Conversacion,
} from '../conversaciones.repository';
import {
  comoSalio,
  CONSULTAR_CABANAS,
  conversacionParaBelia,
  ESQUEMA,
  INSTRUCCIONES,
  loQueEspera,
  loQueHayQueRevisar,
} from './lo-que-sugiere';
import {
  SugerenciasRepository,
  type Sugerencia,
} from './sugerencias.repository';

/** La gente escribe de a pedazos: se espera este silencio antes de pensar. */
export const SILENCIO_MS = 10_000;

/** US$ al mes por empresa, aparte del cupo de la ventanilla (doc 28 §11.8,
 *  D6). Se cambia en Railway con TOPE_ATENDER_USD. */
export const TOPE_POR_DEFECTO_USD = 50;

/** Las veces que puede consultar Aloha para una respuesta. */
const TOPE_DE_CONSULTAS = 3;

const VENTANA_MS = 24 * 3_600_000;

export type RespuestaSugerida =
  | { estado: 'lista'; sugerencia: Sugerencia }
  | { estado: 'nada' | 'espera' | 'sin_cupo' | 'no_pudo' };

/**
 * LA RESPUESTA SUGERIDA (doc 28 §18, sprint 5). BelIA escribe el borrador y
 * una persona lo manda, lo corrige o lo descarta. Esta pieza nunca envía.
 */
@Injectable()
export class SugerenciasService {
  private clienteAnthropic?: Anthropic;
  /** Las que se están pensando: dos pantallas abiertas pagan una sola. */
  private readonly pensando = new Map<number, Promise<RespuestaSugerida>>();

  constructor(
    private readonly repo: SugerenciasRepository,
    private readonly chats: ConversacionesRepository,
    private readonly usoDeIa: UsoDeIaService,
    private readonly estadias: EstadiasDeAlohaService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(SugerenciasService.name);
  }

  protected cliente(): Anthropic {
    this.clienteAnthropic ??= new Anthropic({ maxRetries: 2, timeout: 60_000 });
    return this.clienteAnthropic;
  }

  get modelo(): string {
    return process.env.MODELO_ATENDER?.trim() || MODELO_SONNET;
  }

  private get tope(): number {
    const v = Number(process.env.TOPE_ATENDER_USD);
    return Number.isFinite(v) && v > 0 ? v : TOPE_POR_DEFECTO_USD;
  }

  /** La del último mensaje del cliente; si no existe, la escribe. */
  async para(
    companyId: number,
    chat: Conversacion,
    canal: Canal,
  ): Promise<RespuestaSugerida> {
    if (!canal.activo || chat.estado === 'cerrada' || !sabeAtender(companyId))
      return { estado: 'nada' };
    const mensajes = await this.chats.mensajes(chat.id, companyId);
    const espera = loQueEspera(mensajes);
    if (!espera) return { estado: 'nada' };

    const ya = await this.repo.deMensaje(companyId, chat.id, espera.id);
    if (ya) return this.aLaVista(ya);

    const hace = Date.now() - new Date(espera.enviado_en).getTime();
    // Pasadas 24 horas Meta no deja contestar: no se gasta en pensarla.
    if (hace > VENTANA_MS && canal.tipo !== 'prueba') return { estado: 'nada' };
    if (hace < SILENCIO_MS) return { estado: 'espera' };

    const enCurso = this.pensando.get(espera.id);
    if (enCurso) return enCurso;
    const nueva = this.pensar(companyId, chat.id, espera.id, mensajes).finally(
      () => this.pensando.delete(espera.id),
    );
    this.pensando.set(espera.id, nueva);
    return nueva;
  }

  private aLaVista(s: Sugerencia | null): RespuestaSugerida {
    return s?.estado === 'propuesta'
      ? { estado: 'lista', sugerencia: s }
      : { estado: 'nada' };
  }

  private async pensar(
    companyId: number,
    chatId: number,
    mensajeId: number,
    mensajes: Parameters<typeof conversacionParaBelia>[0],
  ): Promise<RespuestaSugerida> {
    const mes = `${hoyEnChile().slice(0, 7)}-01`;
    const gastado = await this.repo.gastado(
      companyId,
      inicioDelDiaEnChile(mes),
    );
    if (gastado >= this.tope) return { estado: 'sin_cupo' };

    const sabe = cerebroPara(companyId, 'atender');
    const modelo = this.modelo;
    try {
      const { r, precios } = await this.conversar(
        companyId,
        modelo,
        sabe,
        conversacionParaBelia(mensajes),
      );
      // Cortada, rechazada o fuera del formato: no se muestra a medias.
      if (r.stop_reason !== 'end_turn')
        throw new Error(`terminó con ${r.stop_reason ?? 'nada'}`);
      const escrito = JSON.parse(
        r.content
          .filter((b): b is Anthropic.TextBlock => b.type === 'text')
          .map((b) => b.text)
          .join(''),
      ) as Record<
        'accion' | 'texto' | 'nota' | 'no_supo' | 'se_apoya_en',
        string
      >;
      const texto = escrito.texto.trim();
      if (!texto) throw new Error('vino sin texto');
      const accion = escrito.accion === 'pasar' ? 'pasar' : 'responder';
      return this.aLaVista(
        await this.repo.guardar(companyId, chatId, {
          mensaje_id: mensajeId,
          accion,
          texto,
          nota: (accion === 'pasar' && escrito.nota.trim()) || null,
          no_supo: escrito.no_supo.trim() || null,
          se_apoya_en: escrito.se_apoya_en.trim() || null,
          avisos: loQueHayQueRevisar(texto, sabe, precios),
          modelo,
        }),
      );
    } catch (error) {
      this.logger.warn(
        `sin sugerencia para el chat ${chatId}: ${mensajeDe(error)}`,
      );
      return { estado: 'no_pudo' };
    }
  }

  /** Le pregunta a BelIA y, si pide mirar las cabañas, consulta Aloha y
   *  sigue. Cada vuelta anota su gasto. */
  private async conversar(
    companyId: number,
    modelo: string,
    sabe: string,
    conversacion: string,
  ): Promise<{ r: Anthropic.Message; precios: number[] }> {
    const precios: number[] = [];
    const messages: Anthropic.MessageParam[] = [
      { role: 'user', content: conversacion },
    ];
    for (let vuelta = 0; ; vuelta++) {
      const inicio = Date.now();
      const r = await this.cliente().messages.create({
        model: modelo,
        max_tokens: 8000,
        thinking: { type: 'adaptive' },
        output_config: {
          effort: 'medium',
          format: jsonSchemaOutputFormat(ESQUEMA),
        },
        tools: [CONSULTAR_CABANAS],
        // Con las consultas gastadas, contesta con lo que tiene.
        tool_choice: { type: vuelta < TOPE_DE_CONSULTAS ? 'auto' : 'none' },
        system: [
          {
            type: 'text',
            text: `${INSTRUCCIONES}\n\n---\n\n${sabe}`,
            cache_control: { type: 'ephemeral', ttl: '1h' },
          },
        ],
        messages,
      });
      const uso = usoDeLaRespuesta(r.usage);
      void this.usoDeIa.anotar({
        companyId,
        funcion: 'atender_cliente',
        modelo,
        uso: {
          entrada: uso.entrada,
          salida: uso.salida,
          escrituraCache: uso.cacheEscrita,
          lecturaCache: uso.cacheLeida,
        },
        costo: costoDelUso(uso, modelo, '1h'),
        inicio,
      });
      if (r.stop_reason !== 'tool_use' || vuelta >= TOPE_DE_CONSULTAS)
        return { r, precios };
      const respuestas = await Promise.all(
        r.content
          .filter((b): b is Anthropic.ToolUseBlock => b.type === 'tool_use')
          .map(async (b): Promise<Anthropic.ToolResultBlockParam> => {
            const visto = await this.consultar(companyId, b.input);
            if ('cabanas' in visto)
              for (const o of visto.cabanas.flatMap((c) => c.opciones))
                precios.push(
                  ...(o.total ? [o.total] : []),
                  ...(o.por_noche ?? []).map((n) => n.valor),
                );
            return {
              type: 'tool_result',
              tool_use_id: b.id,
              content: JSON.stringify(visto),
            };
          }),
      );
      messages.push(
        { role: 'assistant', content: r.content },
        { role: 'user', content: respuestas },
      );
    }
  }

  /** Lo que pide la IA se revisa como cualquier dato de afuera. Si Aloha no
   *  responde, se le dice: pasa el chat en vez de quedarse sin sugerencia. */
  private async consultar(
    companyId: number,
    pedido: unknown,
  ): Promise<RespuestaDeEstadia> {
    const p = (pedido ?? {}) as Record<string, unknown>;
    try {
      return await this.estadias.ver(
        companyId,
        typeof p.llegada === 'string' ? p.llegada : '',
        typeof p.salida === 'string' ? p.salida : '',
        Number(p.personas),
        hoyEnChile(),
      );
    } catch (error) {
      this.logger.warn(`Aloha no respondió a BelIA: ${mensajeDe(error)}`);
      return {
        problema: 'El sistema de reservas no respondió: pasa el chat.',
      };
    }
  }

  async descartar(user: User, chatId: number, id: number): Promise<void> {
    await this.repo.resolver(user.company_id, chatId, id, {
      estado: 'descartada',
      resuelta_por: user.id,
    });
  }

  /** El equipo respondió: queda si salió tal cual, corregida o sin usar. El
   *  mensaje ya salió, así que esto nunca lanza. */
  async alResponder(
    user: User,
    chatId: number,
    enviado: string,
    partioDe?: number,
  ): Promise<void> {
    try {
      const s = await this.repo.pendiente(user.company_id, chatId);
      if (!s) return;
      const estado = comoSalio(s.texto, enviado, partioDe === s.id);
      await this.repo.resolver(user.company_id, chatId, s.id, {
        estado,
        texto_enviado: enviado,
        resuelta_por: user.id,
      });
      if (s.nota && estado !== 'no_usada')
        await this.chats.anotar(chatId, user.company_id, s.nota, {
          id: null,
          nombre: 'BelIA',
        });
    } catch (error) {
      this.logger.warn(
        `sin anotar qué se hizo con la sugerencia del chat ${chatId}: ${mensajeDe(error)}`,
      );
    }
  }
}
