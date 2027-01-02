import { Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { mensajeDe } from 'src/logging/mensaje-de-error';
import { hoyEnChile } from 'src/oportunidades/analisis/comun';
import {
  ConversacionesRepository,
  type Canal,
  type Conversacion,
} from '../conversaciones.repository';
import { CotizacionesDelChatService } from '../cotizaciones/cotizaciones-del-chat.service';
import { ES_GRANDE, soloEnsaya } from '../cotizaciones/datos-del-evento';
import {
  avisoDePago,
  avisoDePlazoCumplido,
  avisoDeReserva,
} from '../reservas/avisos';
import { avisoDePagado } from '../reservas/late-checkout';
import { LateCheckoutService } from '../reservas/late-checkout.service';
import {
  PagoDeLaReservaService,
  type NovedadDelPago,
} from '../reservas/pago-de-la-reserva.service';
import { ReservasDelChatService } from '../reservas/reservas-del-chat.service';
import type { Quien, ReservaDelChat } from '../reservas/reservas.repository';
import { esAutomatica } from '../respuestas-automaticas';
import { RespuestasGuardadas } from '../respuestas-guardadas.service';
import type { Documento } from '../salida.service';
import { esSimulado } from '../simulado';
import { loQueEspera } from '../sugerencias/lo-que-sugiere';
import type { Sugerencia } from '../sugerencias/sugerencias.repository';
import {
  SILENCIO_MS,
  SugerenciasService,
} from '../sugerencias/sugerencias.service';
import { AQuienPasa } from './a-quien-pasa';
import {
  atiendeBelia,
  esDeNoche,
  horaEnChile,
  puedeRetomar,
} from './quien-atiende';
import { SigueLaPersona } from './sigue-la-persona.service';
import { volvioTrasElSilencio } from './tras-el-silencio';

/** Desde esta hora ya no se reserva para llegar el mismo día. */
export const HORA_TOPE_MISMO_DIA = 19;
/** Un cliente que no para de escribir no deja un turno abierto para siempre. */
const TOPE_DE_VUELTAS = 40;

type Enviar = (
  canal: Canal,
  chat: Conversacion,
  texto: string,
  pdf?: Documento,
) => Promise<boolean>;

/**
 * BELIA ATIENDE SOLA (doc 28 §26 y §31). Qué chats son suyos lo dice
 * `atiendeBelia`, según la configuración del canal. Manda lo que antes solo
 * sugería y, si el canal tiene prendido reservar, reserva y manda el link.
 * Con los datos de un evento crea la cotización; con «Cotizar eventos»
 * prendido y sin nada que revisar, manda el PDF (§32).
 *
 * En un canal de prueba la reserva y el link son SIMULADOS: en Aloha no se
 * escribe nada. En uno de verdad hace falta además `ALOHA_RESERVAS`.
 */
@Injectable()
export class AtiendeSolaService {
  private enviar: Enviar = () => Promise.resolve(false);
  private readonly enTurno = new Set<number>();
  /** Escribieron mientras contestaba: se mira de nuevo al terminar. */
  private readonly otraVez = new Set<number>();

  constructor(
    private readonly chats: ConversacionesRepository,
    private readonly sugerencias: SugerenciasService,
    private readonly reservas: ReservasDelChatService,
    private readonly pagos: PagoDeLaReservaService,
    private readonly cotizaciones: CotizacionesDelChatService,
    private readonly guardadas: RespuestasGuardadas,
    private readonly aQuien: AQuienPasa,
    private readonly logger: PinoLogger,
    private readonly lates: LateCheckoutService,
    private readonly sigue: SigueLaPersona,
  ) {
    this.logger.setContext(AtiendeSolaService.name);
  }

  /** La salida la tiene la bandeja, que conoce las llaves de cada canal. */
  conectar(enviar: Enviar): void {
    this.enviar = enviar;
    this.pagos.alCambiar = (empresa, chatId, r, que) =>
      this.novedad(empresa, chatId, r, que);
    this.lates.alPagar = (empresa, chatId, r, late) =>
      this.confirmarPago(empresa, chatId, avisoDePagado(r, late));
  }

  /** Un mensaje que ella inicia, si el chat sigue siendo suyo (§51). */
  async escribir(
    empresa: number,
    chatId: number,
    texto: string,
  ): Promise<boolean> {
    const esta = await this.leer(empresa, chatId);
    return !!esta && this.enviar(esta.canal, esta.chat, texto);
  }

  private async donde(empresa: number, chatId: number) {
    const [chat, canales] = await Promise.all([
      this.chats.una(chatId, empresa),
      this.chats.canales(empresa),
    ]);
    const canal = canales.find((c) => c.id === chat?.canal_id);
    return chat && canal ? { chat, canal } : null;
  }

  /** El chat, solo si ahora lo contesta ella. */
  private async leer(empresa: number, chatId: number) {
    const esta = await this.donde(empresa, chatId);
    return esta && atiendeBelia(esta.canal, esta.chat) ? esta : null;
  }

  private quien(empresa: number): Quien {
    return { id: null, company_id: empresa, full_name: 'Bela' };
  }

  protected esperar(ms: number): Promise<void> {
    return new Promise((listo) => setTimeout(listo, ms));
  }

  /** Escribió el cliente: si BelIA lo había pasado, nadie lo tomó y es de
   *  noche, lo retoma como estaba antes (§33 y §97). Nunca lanza. */
  async alLlegar(empresa: number, chatId: number): Promise<void> {
    try {
      const esta = await this.donde(empresa, chatId);
      if (esta) {
        await this.trasElSilencio(empresa, esta.canal, esta.chat);
        await this.recibir(empresa, esta.canal, esta.chat);
      }
    } catch (error) {
      this.logger.warn(`sin retomar el chat ${chatId}: ${mensajeDe(error)}`);
    }
    return this.turno(empresa, chatId);
  }

  /** Lo llevaba una persona y el cliente vuelve tras 24 horas: lo retoma Bela,
   *  salvo que haya un reclamo o algo pendiente (§103). Deja `chat` al día. */
  private async trasElSilencio(
    empresa: number,
    canal: Canal,
    chat: Conversacion,
  ): Promise<void> {
    const mensajes = await this.chats.mensajes(chat.id, empresa);
    if (!volvioTrasElSilencio(canal, chat, mensajes)) return;
    const porQue = await this.sigue.porQue(empresa, chat.id, mensajes);
    // Leerlo toma segundos: alguien pudo contestarle o tomarlo entremedio.
    const ahora = (await this.donde(empresa, chat.id))?.chat;
    if (
      !ahora ||
      ahora.estado !== chat.estado ||
      ahora.asignada_a !== chat.asignada_a ||
      !volvioTrasElSilencio(
        canal,
        ahora,
        await this.chats.mensajes(chat.id, empresa),
      )
    ) {
      if (ahora) Object.assign(chat, ahora);
      return;
    }
    const cambios = porQue
      ? {
          estado: 'persona' as const,
          vuelve_a: null,
          // En «Por atender», y no se vuelve a revisar con cada mensaje.
          espera_equipo_en: new Date().toISOString(),
        }
      : {
          estado: 'nueva' as const,
          vuelve_a: null,
          asignada_a: null,
          asignada_nombre: null,
        };
    if (porQue || chat.estado === 'persona')
      await this.chats.anotar(
        chat.id,
        empresa,
        porQue
          ? `Volvió a escribir y sigue con una persona: ${porQue}.`
          : `Volvió a escribir después de un día y lo retoma Bela.${chat.asignada_nombre ? ` Lo llevaba ${chat.asignada_nombre}.` : ''}`,
        { id: null, nombre: 'Bela' },
      );
    await this.chats.cambiar(chat.id, empresa, cambios);
    Object.assign(chat, cambios);
  }

  private async recibir(empresa: number, canal: Canal, chat: Conversacion) {
    const mensajes = await this.chats.mensajes(chat.id, empresa);
    const deNoche = esDeNoche(new Date());
    const retoma = deNoche && !!chat.vuelve_a && puedeRetomar(chat, mensajes);
    // De día, lo que ella siguió de noche ya es de la persona.
    const entrega =
      !deNoche &&
      !!chat.espera_equipo_en &&
      (chat.estado === 'nueva' || chat.estado === 'belia');
    // Escribió mientras le contestaban: la base lo dio por contestado (§83).
    const espera = loQueEspera(mensajes);
    const callado = chat.ultimo_sentido === 'sale' && !!espera;
    if (retoma || entrega || callado)
      await this.chats.cambiar(chat.id, empresa, {
        // `vuelve_a` queda: lo pendiente de Recepción sigue sin verse.
        ...(retoma && { estado: chat.vuelve_a! }),
        ...(entrega && {
          estado: 'persona' as const,
          vuelve_a: chat.vuelve_a ?? (chat.estado as 'nueva' | 'belia'),
        }),
        ...(callado && {
          ultimo_sentido: 'entra' as const,
          ultimo_mensaje: espera.texto ?? chat.ultimo_mensaje,
          sin_leer: chat.sin_leer || 1,
        }),
      });
    // Lo que no contesta Bela tampoco queda para nadie en particular.
    if (
      !retoma &&
      !chat.asignada_a &&
      chat.estado !== 'cerrada' &&
      !atiendeBelia(canal, chat)
    )
      await this.aQuien.asignar(empresa, canal, chat.id);
  }

  /** Contesta lo que esté esperando. Un turno a la vez por chat. Nunca lanza. */
  async turno(empresa: number, chatId: number): Promise<void> {
    if (this.enTurno.has(chatId)) {
      this.otraVez.add(chatId);
      return;
    }
    this.enTurno.add(chatId);
    try {
      do {
        this.otraVez.delete(chatId);
        await this.atender(empresa, chatId);
      } while (this.otraVez.has(chatId));
    } catch (error) {
      this.logger.warn(
        `Bela no pudo atender el chat ${chatId}: ${mensajeDe(error)}`,
      );
    } finally {
      this.enTurno.delete(chatId);
      this.otraVez.delete(chatId);
    }
  }

  private async atender(empresa: number, chatId: number): Promise<void> {
    for (let vuelta = 0; vuelta < TOPE_DE_VUELTAS; vuelta++) {
      const esta = await this.leer(empresa, chatId);
      if (!esta) return;
      const espera = loQueEspera(await this.chats.mensajes(chatId, empresa));
      if (!espera) {
        // Contestado todo: ahora, su cotización. Armarla toma un minuto y el
        // cliente pudo escribir otra cosa, así que se vuelve a mirar.
        if (await this.cotizar(empresa, esta.canal, esta.chat)) continue;
        return;
      }
      const falta = SILENCIO_MS - (Date.now() - Date.parse(espera.enviado_en));
      if (falta > 0) {
        await this.esperar(falta + 200);
        continue;
      }
      const r = await this.sugerencias.para(empresa, esta.chat, esta.canal);
      if (r.estado === 'espera') {
        await this.esperar(1000);
        continue;
      }
      if (r.estado === 'nada') return;
      if (r.estado !== 'lista')
        return this.pasar(
          empresa,
          esta.chat,
          r.estado === 'sin_cupo'
            ? 'Se acabó el cupo de IA del mes: no pude contestar.'
            : 'No pude escribir la respuesta. Contéstale tú.',
          true,
        );
      // Pensar toma segundos: pudo escribir otra cosa o tomarlo una persona.
      const sigue = await this.leer(empresa, chatId);
      if (!sigue) return;
      const ultimo = loQueEspera(await this.chats.mensajes(chatId, empresa));
      if (ultimo?.id !== r.sugerencia.mensaje_id) continue;
      await this.contestar(empresa, sigue.canal, sigue.chat, r.sugerencia);
      if (r.sugerencia.es_empresa)
        await this.aQuien.asignarEmpresa(empresa, sigue.canal, chatId);
    }
  }

  private async contestar(
    empresa: number,
    canal: Canal,
    chat: Conversacion,
    s: Sugerencia,
  ): Promise<void> {
    // Un precio o un enlace sin aprobar no sale solo.
    if (s.avisos.length)
      return this.pasar(
        empresa,
        chat,
        `No mandé mi respuesta: ${s.avisos.join('; ')}. Quedó como sugerencia.`,
        true,
      );

    // Por correo, lo que toca una persona no lleva un «ya te contestan», y a
    // una empresa le escribe Camila: su texto queda sugerido (§78).
    if (canal.tipo === 'correo' && (s.accion === 'pasar' || s.es_empresa))
      return this.pasar(empresa, chat, s.nota ?? undefined, s.puede_seguir);
    // Un «gracias» o un «recibido» por correo no se contesta: se cierra.
    if (canal.tipo === 'correo' && s.se_despide && !chat.vuelve_a) {
      await this.chats.cambiar(chat.id, empresa, {
        estado: 'cerrada',
        sin_leer: 0,
      });
      return this.chats.anotarCierre(chat.id, empresa, 'consulta', {
        id: null,
        nombre: 'Bela',
      });
    }

    let texto = s.texto;
    let porQue: string | null = null;
    // Lo que ya se ve en la tarjeta de la reserva no se repite en una nota.
    let porAprobar = false;
    let nota = s.nota;
    // Con los datos completos se reserva aunque además pase el chat (§101).
    if (!s.es_empresa) {
      const lista = await this.pagos.guardada(empresa, chat.id);
      if (lista?.estado !== 'preparada') {
        // Nada por reservar.
      } else if (!canal.reserva_sola) porAprobar = true;
      else if (await this.recienPedida(empresa, chat.id, lista)) {
        const hecha = await this.reservarYCobrar(empresa, canal, chat, lista);
        if ('texto' in hecha) {
          texto = hecha.texto;
          nota = `Ya la reservé y le mandé el link. ${s.nota ?? ''}`.trim();
        } else porQue = hecha.problema;
      }
    }

    let pdf: Documento | null = null;
    if (texto === s.texto && s.respuesta_id)
      try {
        pdf = await this.guardadas.documento(empresa, s.respuesta_id);
      } catch {
        porQue = 'Le contesté sin el PDF: no lo pude abrir. Mándaselo tú.';
      }
    if (!(await this.enviar(canal, chat, texto, pdf ?? undefined)))
      return this.pasar(
        empresa,
        chat,
        'Mi respuesta no salió. Contéstale tú.',
        true,
      );
    await this.sugerencias.alResponder(
      this.quien(empresa),
      chat.id,
      texto,
      texto === s.texto ? s.id : undefined,
    );
    // Al pasar, la nota con el resumen ya la dejó `alResponder`, salvo que
    // haya salido el aviso de la reserva en vez de su texto.
    if (porQue || porAprobar)
      await this.pasar(empresa, chat, porQue ?? undefined, s.puede_seguir);
    else if (s.accion === 'pasar')
      await this.pasar(
        empresa,
        chat,
        texto === s.texto ? undefined : (nota ?? undefined),
        s.puede_seguir,
      );
    // Se despidió: en un par de horas se cierra solo (§51).
    else if (s.se_despide && !chat.vuelve_a)
      await this.chats.cambiar(chat.id, empresa, {
        despedida_en: new Date().toISOString(),
      });
    // Contestó otra cosa, y lo que dejó al equipo sigue pendiente.
    else if (chat.vuelve_a)
      await this.chats.cambiar(chat.id, empresa, { sin_leer: 1 });
  }

  /** Quedó lista con lo que el cliente acaba de escribir. Una de antes ya la
   *  tiene una persona: un «gracias» o un «mejor no» no la reserva (§101). */
  private async recienPedida(
    empresa: number,
    chatId: number,
    lista: ReservaDelChat,
  ): Promise<boolean> {
    const nuestra = (await this.chats.mensajes(chatId, empresa))
      .filter(
        (m) =>
          m.sentido === 'sale' &&
          m.estado !== 'fallo' &&
          m.estado !== 'borrado' &&
          !esAutomatica(m),
      )
      .at(-1);
    return !nuestra || lista.mensaje_id > nuestra.id;
  }

  /** Da el paso que le toque a la cotización del chat: crearla o mandarla.
   *  Verdadero si queda otro por dar. */
  private async cotizar(
    empresa: number,
    canal: Canal,
    chat: Conversacion,
  ): Promise<boolean> {
    const c = await this.cotizaciones.guardada(empresa, chat.id);
    const yo = this.quien(empresa);
    try {
      if (c?.estado === 'preparada') {
        // Apagado, no crea nada: quedan los datos y la crea una persona.
        if (!canal.cotiza_sola) {
          await this.pasar(empresa, chat);
          return false;
        }
        if (soloEnsaya(canal)) {
          await this.pasar(
            empresa,
            chat,
            'Ensayo: con un cliente, aquí creo la cotización con estos datos.',
          );
          return false;
        }
        const lista = await this.cotizaciones.crear(yo, canal, chat, c.id);
        const n = String(lista.cotizacion?.quotation_number ?? '');
        const total = Number(lista.cotizacion?.total_amount) || 0;
        if (!lista.por_revisar.length) return true;
        await this.pasar(
          empresa,
          chat,
          // Armada, la tarjeta ya dice cuánto vale y qué revisar.
          total
            ? undefined
            : `Creé el requerimiento N° ${n}, pero falta armarlo.`,
        );
        if (lista.por_revisar.some((p) => p.endsWith(ES_GRANDE)))
          await this.aQuien.asignarEmpresa(empresa, canal, chat.id);
      } else if (
        c?.estado === 'lista' &&
        // La que creó una persona, la manda una persona.
        !c.resuelta_por &&
        !c.por_revisar.length &&
        canal.cotiza_sola
      ) {
        const motivo = await this.cotizaciones.enviar(yo, canal, chat, c.id);
        if (motivo)
          await this.pasar(
            empresa,
            chat,
            `La cotización está armada, pero no salió: ${motivo}`,
          );
      }
    } catch (error) {
      await this.pasar(
        empresa,
        chat,
        `No terminé su cotización: ${mensajeDe(error)}`,
      );
    }
    return false;
  }

  /** Reserva y crea el link. Lo que no resulte lo sigue una persona. */
  private async reservarYCobrar(
    empresa: number,
    canal: Canal,
    chat: Conversacion,
    lista: ReservaDelChat,
  ): Promise<{ texto: string } | { problema: string }> {
    if (
      lista.llegada === hoyEnChile() &&
      horaEnChile(new Date()) >= HORA_TOPE_MISMO_DIA
    )
      return {
        problema: `Quiere llegar hoy y ya pasaron las ${String(HORA_TOPE_MISMO_DIA)}:00: no la reservé.`,
      };
    const simulada = esSimulado(canal);
    const yo = this.quien(empresa);
    try {
      await this.reservas.reservar(
        yo,
        chat.id,
        lista.id,
        simulada,
        canal.tipo === 'correo',
      );
      await this.pagos.crearLink(yo, chat.id, lista.id, simulada);
    } catch (error) {
      return { problema: `No terminé la reserva sola: ${mensajeDe(error)}` };
    }
    const r = await this.pagos.guardada(empresa, chat.id);
    return r?.estado === 'reservada' && r.link_pago
      ? { texto: avisoDeReserva(r) }
      : { problema: 'La reserva no quedó clara: revísala en Aloha.' };
  }

  /** El chat queda para una persona, sin leer y arriba. Con `retoma`, BelIA
   *  sigue de noche si el cliente vuelve a escribir antes que el equipo. */
  private async pasar(
    empresa: number,
    chat: Conversacion,
    nota?: string,
    retoma = false,
  ) {
    if (nota)
      await this.chats.anotar(chat.id, empresa, nota, {
        id: null,
        nombre: 'Bela',
      });
    await this.chats.cambiar(chat.id, empresa, {
      estado: 'persona',
      vuelve_a:
        retoma && (chat.estado === 'nueva' || chat.estado === 'belia')
          ? chat.estado
          : null,
      // Si ya esperaba, es la misma espera: no se avisa dos veces.
      espera_equipo_en: chat.espera_equipo_en ?? new Date().toISOString(),
      pospuesta_hasta: null,
      sin_leer: 1,
    });
    const esta = await this.donde(empresa, chat.id);
    if (esta) await this.aQuien.asignar(empresa, esta.canal, chat.id);
  }

  /** Pagó, o se le cumplió el plazo: se lo cuenta al cliente. Verdadero si se
   *  hizo cargo; si no, sigue el aviso de siempre al equipo. */
  private async novedad(
    empresa: number,
    chatId: number,
    r: ReservaDelChat,
    que: NovedadDelPago,
  ): Promise<boolean> {
    try {
      if (que === 'pagada')
        return await this.confirmarPago(empresa, chatId, avisoDePago(r));
      const esta = await this.leer(empresa, chatId);
      if (!esta?.canal.reserva_sola) {
        const donde = await this.donde(empresa, chatId);
        if (donde) await this.aQuien.asignar(empresa, donde.canal, chatId);
        return false;
      }
      await this.pagos.liberar(this.quien(empresa), chatId, r.id);
      const texto = avisoDePlazoCumplido(r);
      if (!(await this.enviar(esta.canal, esta.chat, texto)))
        await this.pasar(
          empresa,
          esta.chat,
          `No le llegó este aviso: ${texto}`,
        );
      return true;
    } catch (error) {
      this.logger.warn(
        `Bela no avisó en el chat ${chatId}: ${mensajeDe(error)}`,
      );
      return false;
    }
  }

  /** Que se recibió el pago se le dice siempre, también si el chat lo lleva una
   *  persona (§48): el que manda su comprobante pasa a una, y se quedaba sin
   *  saber. El chat sigue siendo de quien lo tenía. */
  private async confirmarPago(
    empresa: number,
    chatId: number,
    texto: string,
  ): Promise<boolean> {
    const esta = await this.donde(empresa, chatId);
    if (!esta?.canal.activo) return false;
    const { canal, chat } = esta;
    const suyo = atiendeBelia(canal, chat);
    const antes = suyo ? [] : await this.chats.mensajes(chatId, empresa);
    if (!(await this.enviar(canal, chat, texto))) {
      await this.pasar(empresa, chat, `No le llegó este aviso: ${texto}`);
      return true;
    }
    if (suyo || chat.estado === 'cerrada') return true;
    await this.chats.cambiar(chatId, empresa, {
      // Si ya le contestó una persona, este aviso no se lo devuelve a BelIA.
      ...(chat.estado === 'persona' &&
        !puedeRetomar(chat, antes) && { vuelve_a: null }),
      // Lo que escribió el cliente sigue esperando a una persona.
      ...(chat.ultimo_sentido === 'entra' && {
        espera_equipo_en: chat.espera_equipo_en ?? new Date().toISOString(),
        sin_leer: 1,
      }),
    });
    if (chat.ultimo_sentido === 'entra')
      await this.aQuien.asignar(empresa, canal, chatId);
    return true;
  }
}
