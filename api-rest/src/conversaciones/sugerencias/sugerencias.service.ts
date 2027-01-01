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
import { ChoquesDeFechaService } from 'src/quotations/choques/choques.service';
import type { User } from 'src/users/entities/user.entity';
import { UsoDeIaService } from 'src/uso-de-ia/uso-de-ia.service';
import {
  ConversacionesRepository,
  type Canal,
  type Conversacion,
  type Mensaje,
} from '../conversaciones.repository';
import { conElSobre, POR_CORREO } from '../correo/para-belia';
import type { DatosDelEvento } from '../cotizaciones/cotizaciones-del-chat.repository';
import { CotizacionesDelChatService } from '../cotizaciones/cotizaciones-del-chat.service';
import { cambioDeLaCotizacion } from '../cotizaciones/para-belia';
import { notaDelPedido } from '../reservas/late-checkout';
import {
  LateCheckoutService,
  type PedidoDeLate,
} from '../reservas/late-checkout.service';
import { PagoDeLaReservaService } from '../reservas/pago-de-la-reserva.service';
import { cambioDeLaReserva } from '../reservas/para-belia';
import { ReservasDelChatService } from '../reservas/reservas-del-chat.service';
import type { DatosDeReserva, Quien } from '../reservas/reservas.repository';
import {
  RespuestasGuardadas,
  type RespuestaParaBelia,
} from '../respuestas-guardadas.service';
import {
  conSusArchivos,
  leerArchivos,
  loPrivadoQueSale,
  montoDeLoNuestro,
  notasParaBelia,
  type ArchivoLeido,
} from './lo-que-adjuntaron';
import {
  comoSalio,
  CONSULTAR_CABANAS,
  conSuNombre,
  conversacionParaBelia,
  enChile,
  enlacesDe,
  ESQUEMA,
  INSTRUCCIONES,
  laEstadia,
  LATE_CHECKOUT,
  loQueEspera,
  loQueHayQueRevisar,
  montosDe,
  preciosQueYaDio,
  PREPARAR_RESERVA,
  prepararCotizacion,
  prometeRespuesta,
  respuestasParaBelia,
  VER_FECHA,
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
// Sin esto, si una consulta le devuelve un problema tres veces, contesta con el
// texto vacío y el cliente queda sin respuesta (doc 28 §86).
const SIN_MAS_CONSULTAS =
  'Ya no puedes hacer más consultas en esta respuesta. Escribe ahora el mensaje para el cliente con lo que tienes: texto nunca va vacío. Si faltó un dato que él puede dar, pídeselo; si no, pasa el chat y dile que recepción le responde por aquí.';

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
    private readonly reservas: ReservasDelChatService,
    private readonly pagos: PagoDeLaReservaService,
    private readonly cotizaciones: CotizacionesDelChatService,
    private readonly guardadas: RespuestasGuardadas,
    private readonly logger: PinoLogger,
    private readonly lates: LateCheckoutService,
    private readonly choques: ChoquesDeFechaService,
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
    if (
      !canal.activo ||
      canal.belia === 'apagada' ||
      chat.estado === 'cerrada' ||
      !sabeAtender(companyId)
    )
      return { estado: 'nada' };
    const mensajes = await this.chats.mensajes(chat.id, companyId);
    const espera = loQueEspera(mensajes);
    if (!espera) return { estado: 'nada' };

    const ya = await this.repo.deMensaje(companyId, chat.id, espera.id);
    if (ya && !(await this.quedoVieja(companyId, chat.id, ya)))
      return this.aLaVista(ya);

    const hace = Date.now() - new Date(espera.enviado_en).getTime();
    // Pasadas 24 horas Meta no deja contestar: no se gasta en pensarla.
    const conVentana = canal.tipo !== 'prueba' && canal.tipo !== 'correo';
    if (hace > VENTANA_MS && conVentana) return { estado: 'nada' };
    if (hace < SILENCIO_MS) return { estado: 'espera' };

    const enCurso = this.pensando.get(espera.id);
    if (enCurso) {
      const r = await enCurso;
      // La reserva pudo cambiar mientras se pensaba.
      return r.estado === 'lista' ? this.para(companyId, chat, canal) : r;
    }
    const nueva = this.pensar(
      companyId,
      chat,
      canal,
      espera.id,
      mensajes,
      ya?.id,
    ).finally(() => this.pensando.delete(espera.id));
    this.pensando.set(espera.id, nueva);
    return nueva;
  }

  /** La escribe otra vez: aprendió algo, o el equipo le dio un `dato` que
   *  vale solo para esta respuesta (§43). */
  async deNuevo(
    companyId: number,
    chat: Conversacion,
    canal: Canal,
    s: Sugerencia,
    dato?: string,
  ): Promise<RespuestaSugerida> {
    return this.pensar(
      companyId,
      chat,
      canal,
      s.mensaje_id,
      await this.chats.mensajes(chat.id, companyId),
      s.id,
      dato,
    );
  }

  /** Se escribió antes de que cambiara su reserva o le llegara su
   *  cotización: ya no es cierta. */
  private async quedoVieja(companyId: number, chatId: number, s: Sugerencia) {
    if (s.estado !== 'propuesta') return false;
    const [r, c] = await Promise.all([
      this.pagos.guardada(companyId, chatId),
      this.cotizaciones.guardada(companyId, chatId),
    ]);
    return (
      Math.max(cambioDeLaReserva(r), cambioDeLaCotizacion(c)) >
      Date.parse(s.created_at)
    );
  }

  private aLaVista(s: Sugerencia | null): RespuestaSugerida {
    return s?.estado === 'propuesta'
      ? { estado: 'lista', sugerencia: s }
      : { estado: 'nada' };
  }

  private async pensar(
    companyId: number,
    chat: Conversacion,
    canal: Canal,
    mensajeId: number,
    mensajes: Mensaje[],
    anterior?: number,
    dato?: string,
  ): Promise<RespuestaSugerida> {
    const chatId = chat.id;
    const mes = `${hoyEnChile().slice(0, 7)}-01`;
    const gastado = await this.repo.gastado(
      companyId,
      inicioDelDiaEnChile(mes),
    );
    if (gastado >= this.tope) return { estado: 'sin_cupo' };

    const sabe = [
      cerebroPara(companyId, 'atender'),
      ...(dato
        ? [`# Dato del equipo, solo para esta respuesta\n\n${dato}`]
        : []),
    ].join('\n\n---\n\n');
    const modelo = this.modelo;
    try {
      const [suya, suCotizacion, puede, tipo, cerrados, notas, archivos] =
        await Promise.all([
          this.pagos.paraBelia(companyId, chatId),
          this.cotizaciones.paraBelia(companyId, chatId),
          this.cotizaciones.seCotiza(companyId),
          this.guardadas.paraBelia(companyId, mensajes),
          this.choques.diasCerrados(companyId),
          this.chats.notas(chatId, companyId),
          leerArchivos(mensajes, (ruta) => this.chats.bajarPdf(ruta)),
        ]);
      // Después de mirar Aloha, que pudo cambiarla recién.
      const leida = new Date().toISOString();
      const { r, precios, reserva, evento, late } = await this.conversar(
        companyId,
        chatId,
        modelo,
        sabe,
        // Quién escribe y el asunto son parte de lo que dijo el cliente.
        canal.tipo === 'correo' ? conElSobre(mensajes, chat) : mensajes,
        {
          porCorreo: canal.tipo === 'correo',
          reserva: suya,
          cotizacion: suCotizacion,
          puede,
          telefono: this.cotizaciones.telefonoDe(canal, chat),
          tipo,
          cerrados,
          notas: notasParaBelia(notas, enChile),
          archivos,
        },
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
      > & {
        es_empresa?: boolean;
        puede_seguir?: boolean;
        se_despide?: boolean;
        se_ensena?: boolean;
        respuesta?: number;
        monto_visto?: number;
        estadia?: unknown;
      };
      const texto = escrito.texto.trim();
      if (!texto) throw new Error('vino sin texto');
      // A una empresa la atiende siempre una persona, aunque BelIA siga.
      const empresa = escrito.es_empresa === true;
      const noSupo = escrito.no_supo.trim();
      // Prometió averiguar algo y no pasó el chat: nadie se iba a enterar.
      const quedoDebiendo =
        escrito.accion !== 'pasar' && !!noSupo && prometeRespuesta(texto);
      const accion =
        empresa || late || quedoDebiendo || escrito.accion === 'pasar'
          ? 'pasar'
          : 'responder';
      const nota = [
        empresa && 'Es una empresa: la toma un ejecutivo.',
        late
          ? notaDelPedido(late.monto)
          : escrito.nota.trim() || (quedoDebiendo && `Averiguar: ${noSupo}`),
      ]
        .filter(Boolean)
        .join('\n');
      // Antes que el texto: si dice que recepción confirma, tiene que haber
      // algo que confirmar.
      if (reserva)
        await this.reservas.guardar(companyId, chatId, mensajeId, reserva);
      if (late) await this.lates.guardar(companyId, chatId, late);
      if (evento && !empresa)
        await this.cotizaciones.guardar(companyId, chatId, mensajeId, evento);
      const avisos = [
        ...loPrivadoQueSale(
          texto,
          notas.map((n) => n.texto),
          sabe,
        ),
        ...loQueHayQueRevisar(
          texto,
          sabe,
          [
            ...precios,
            ...montoDeLoNuestro(escrito.monto_visto, archivos),
            ...preciosQueYaDio(mensajes),
          ],
          [
            ...(suya?.enlaces ?? []),
            ...tipo.flatMap((t) => enlacesDe(t.texto)),
          ],
          mensajes
            .filter((m) => m.sentido === 'sale' && m.estado !== 'fallo')
            .flatMap((m) => montosDe(m.texto ?? '')),
        ),
      ];
      const s = {
        mensaje_id: mensajeId,
        accion,
        texto,
        nota: (accion === 'pasar' && nota) || null,
        puede_seguir:
          accion === 'pasar' &&
          !empresa &&
          (!!late || quedoDebiendo || escrito.puede_seguir === true),
        se_despide: accion === 'responder' && escrito.se_despide === true,
        es_empresa: empresa,
        estadia: laEstadia(escrito.estadia),
        no_supo: noSupo || null,
        // Lo de este cliente o de este día no se enseña: no va a la lista.
        ...(noSupo && escrito.se_ensena === false
          ? { no_supo_visto_en: leida }
          : {}),
        se_apoya_en: escrito.se_apoya_en.trim() || null,
        // Solo una de las que se le mostraron.
        respuesta_id:
          tipo.find((t) => t.id === escrito.respuesta && !t.ya_salio)?.id ??
          null,
        avisos,
        modelo,
        created_at: leida,
      } as const;
      return this.aLaVista(
        await (anterior
          ? this.repo.rehacer(companyId, chatId, anterior, s)
          : this.repo.guardar(companyId, chatId, s)),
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
    chatId: number,
    modelo: string,
    sabe: string,
    mensajes: Mensaje[],
    suyo: {
      porCorreo: boolean;
      reserva: Awaited<ReturnType<PagoDeLaReservaService['paraBelia']>>;
      cotizacion: Awaited<ReturnType<CotizacionesDelChatService['paraBelia']>>;
      puede: Awaited<ReturnType<CotizacionesDelChatService['seCotiza']>>;
      telefono: string | null;
      tipo: RespuestaParaBelia[];
      /** Días en que el recinto es solo de un evento (§82). */
      cerrados: string[];
      /** Lo que anotó el equipo y lo que se mandaron (§89). */
      notas: ReturnType<typeof notasParaBelia>;
      archivos: ArchivoLeido[];
    },
  ): Promise<{
    r: Anthropic.Message;
    precios: number[];
    reserva?: DatosDeReserva;
    evento?: DatosDelEvento;
    late?: PedidoDeLate;
  }> {
    const { reserva: suya, cotizacion, puede, telefono, tipo } = suyo;
    const precios: number[] = [
      ...(suya?.montos ?? []),
      ...(cotizacion?.montos ?? []),
      ...tipo.flatMap((t) => montosDe(t.texto)),
    ];
    let reserva: DatosDeReserva | undefined;
    let evento: DatosDelEvento | undefined;
    let late: PedidoDeLate | undefined;
    const loQueLee = (archivos: ArchivoLeido[]) =>
      conSusArchivos(
        conversacionParaBelia(
          mensajes,
          {
            ...(suyo.cerrados.length && {
              cerrado_al_publico: suyo.cerrados.map(conSuNombre),
            }),
            ...(suya && { reserva_de_este_chat: suya.datos }),
            ...(cotizacion && { cotizacion_de_este_chat: cotizacion.datos }),
            ...(suyo.notas.length && { notas_internas: suyo.notas }),
            ...(telefono && { telefono_del_chat: 'lo tenemos' }),
            ...(tipo.some((t) => t.ya_salio) && {
              pdf_ya_enviado: tipo.filter((t) => t.ya_salio).map((t) => t.id),
            }),
          },
          undefined,
          archivos.map((a) => a.ruta),
        ),
        archivos,
      );
    const messages: Anthropic.MessageParam[] = [
      { role: 'user', content: loQueLee(suyo.archivos) },
    ];
    for (let vuelta = 0; ; vuelta++) {
      const inicio = Date.now();
      const pedir = () =>
        this.cliente().messages.create({
          model: modelo,
          max_tokens: 8000,
          thinking: { type: 'adaptive' },
          output_config: {
            effort: 'medium',
            format: jsonSchemaOutputFormat(ESQUEMA),
          },
          tools: [
            CONSULTAR_CABANAS,
            PREPARAR_RESERVA,
            LATE_CHECKOUT,
            ...(puede ? [VER_FECHA, prepararCotizacion(puede)] : []),
          ],
          // Con las consultas gastadas, contesta con lo que tiene.
          tool_choice: { type: vuelta < TOPE_DE_CONSULTAS ? 'auto' : 'none' },
          system: [
            {
              type: 'text',
              text: `${INSTRUCCIONES}\n\n---\n\n${sabe}`,
              cache_control: { type: 'ephemeral', ttl: '1h' },
            },
            ...(suyo.porCorreo
              ? [{ type: 'text' as const, text: POR_CORREO }]
              : []),
            // Aparte y también en la caché: pueden ser muchas, y son las mismas
            // para todos los chats del canal (§49).
            ...(tipo.length
              ? [
                  {
                    type: 'text' as const,
                    text: respuestasParaBelia(tipo),
                    cache_control: {
                      type: 'ephemeral' as const,
                      ttl: '1h' as const,
                    },
                  },
                ]
              : []),
          ],
          messages,
        });
      // Un archivo que la IA no acepta no deja al cliente sin respuesta.
      const r = await pedir().catch((error: unknown) => {
        if (
          vuelta ||
          !suyo.archivos.length ||
          !(error instanceof Anthropic.BadRequestError)
        )
          throw error;
        this.logger.warn(
          `chat ${chatId}: sin sus archivos, ${mensajeDe(error)}`,
        );
        messages[0].content = loQueLee([]);
        return pedir();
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
        return { r, precios, reserva, evento, late };
      const respuestas = await Promise.all(
        r.content
          .filter((b): b is Anthropic.ToolUseBlock => b.type === 'tool_use')
          .map(async (b): Promise<Anthropic.ToolResultBlockParam> => {
            if (b.name === PREPARAR_RESERVA.name) {
              const lista = suya?.hecha
                ? {
                    problema:
                      'Ya tiene una reserva en este chat. Si quiere otra o cambiarla, pasa el chat.',
                  }
                : await this.dejarLista(companyId, b.input, mensajes, telefono);
              if ('datos' in lista) {
                reserva = lista.datos;
                precios.push(lista.datos.total);
              }
              return {
                type: 'tool_result',
                tool_use_id: b.id,
                content: JSON.stringify(
                  'datos' in lista
                    ? {
                        lista: true,
                        cabana: lista.datos.cabana,
                        tarifa: lista.datos.tarifa,
                        total: lista.datos.total,
                        ojo: 'Todavía no está reservada. Contesta («responder») que por aquí le mandamos el link para pagar.',
                      }
                    : lista,
                ),
              };
            }
            if (b.name === LATE_CHECKOUT.name) {
              const visto = await this.lates.ver(
                companyId,
                chatId,
                (b.input as { lo_quiere?: unknown } | null)?.lo_quiere === true,
                mensajes,
              );
              if ('valor' in visto) {
                precios.push(visto.valor);
                late = visto.pedido;
              }
              return {
                type: 'tool_result',
                tool_use_id: b.id,
                content: JSON.stringify(
                  'valor' in visto
                    ? {
                        valor: visto.valor,
                        hasta: visto.hasta,
                        ...(visto.pedido && { pedido: true }),
                        ojo: 'No está confirmado: díselo, recepción ve si se puede ese día.',
                      }
                    : visto,
                ),
              };
            }
            if (puede && b.name === VER_FECHA.name)
              return {
                type: 'tool_result',
                tool_use_id: b.id,
                content: JSON.stringify(
                  await this.cotizaciones.verFecha(
                    companyId,
                    (b.input ?? {}) as Record<string, unknown>,
                  ),
                ),
              };
            if (puede && b.name === 'preparar_cotizacion') {
              const lista = cotizacion?.hecha
                ? {
                    problema:
                      'Ya tiene una cotización en este chat. Si quiere otra o cambiarla, pasa el chat.',
                  }
                : await this.cotizaciones.preparar(
                    companyId,
                    (b.input ?? {}) as Record<string, unknown>,
                    mensajes,
                    puede,
                    telefono,
                  );
              if ('datos' in lista) evento = lista.datos as DatosDelEvento;
              return {
                type: 'tool_result',
                tool_use_id: b.id,
                content: JSON.stringify(
                  'datos' in lista
                    ? {
                        lista: true,
                        ojo: 'Todavía no hay valor ni fecha reservada: dile que se la estamos preparando.',
                      }
                    : lista,
                ),
              };
            }
            const visto = await this.consultar(companyId, b.input);
            if ('cabanas' in visto)
              for (const o of [visto, ...(visto.otras_fechas ?? [])]
                .flatMap((f) => f.cabanas)
                .flatMap((c) => c.opciones))
                precios.push(
                  ...[o.total, o.por_noche].filter((v): v is number => !!v),
                );
            return {
              type: 'tool_result',
              tool_use_id: b.id,
              // Los códigos de Aloha no le sirven a la IA.
              content: JSON.stringify(visto, (k, v: unknown) =>
                k.endsWith('_id') ? undefined : v,
              ),
            };
          }),
      );
      messages.push(
        { role: 'assistant', content: r.content },
        {
          role: 'user',
          content:
            vuelta + 1 < TOPE_DE_CONSULTAS
              ? respuestas
              : [...respuestas, { type: 'text', text: SIN_MAS_CONSULTAS }],
        },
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
        p.personas == null ? null : Number(p.personas),
        hoyEnChile(),
        p.todas === true,
      );
    } catch (error) {
      this.logger.warn(`Aloha no respondió a Bela: ${mensajeDe(error)}`);
      return {
        problema: 'El sistema de reservas no respondió: pasa el chat.',
      };
    }
  }

  private async dejarLista(
    companyId: number,
    pedido: unknown,
    mensajes: Mensaje[],
    telefono: string | null,
  ) {
    try {
      const lista = await this.reservas.preparar(
        companyId,
        (pedido ?? {}) as Record<string, unknown>,
        mensajes,
        telefono,
      );
      if ('problema' in lista)
        this.logger.warn(`la reserva no quedó lista: ${lista.problema}`);
      return lista;
    } catch (error) {
      this.logger.warn(`sin preparar la reserva: ${mensajeDe(error)}`);
      return { problema: 'El sistema de reservas no respondió: pasa el chat.' };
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
    user: Quien,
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
          nombre: 'Bela',
        });
    } catch (error) {
      this.logger.warn(
        `sin anotar qué se hizo con la sugerencia del chat ${chatId}: ${mensajeDe(error)}`,
      );
    }
  }
}
