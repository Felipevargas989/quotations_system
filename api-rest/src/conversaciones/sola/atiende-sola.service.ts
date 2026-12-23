import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PinoLogger } from 'nestjs-pino';
import { mensajeDe } from 'src/logging/mensaje-de-error';
import { hoyEnChile } from 'src/oportunidades/analisis/comun';
import {
  ConversacionesRepository,
  type Canal,
  type Conversacion,
} from '../conversaciones.repository';
import {
  avisoDePago,
  avisoDePlazoCumplido,
  avisoDeReserva,
} from '../reservas/avisos';
import {
  PagoDeLaReservaService,
  type NovedadDelPago,
} from '../reservas/pago-de-la-reserva.service';
import { ReservasDelChatService } from '../reservas/reservas-del-chat.service';
import type { Quien, ReservaDelChat } from '../reservas/reservas.repository';
import { loQueEspera } from '../sugerencias/lo-que-sugiere';
import type { Sugerencia } from '../sugerencias/sugerencias.repository';
import {
  SILENCIO_MS,
  SugerenciasService,
} from '../sugerencias/sugerencias.service';

/** Desde esta hora ya no se reserva para llegar el mismo día. */
export const HORA_TOPE_MISMO_DIA = 19;
/** Un cliente que no para de escribir no deja un turno abierto para siempre. */
const TOPE_DE_VUELTAS = 40;

type Enviar = (
  canal: Canal,
  chat: Conversacion,
  texto: string,
) => Promise<boolean>;

const horaEnChile = (ahora: Date) =>
  Number(
    ahora.toLocaleString('en-GB', {
      timeZone: 'America/Santiago',
      hour: '2-digit',
      hour12: false,
    }),
  );

/**
 * BELIA ATIENDE SOLA (doc 28 §26). Toma los chats en estado `belia`: manda lo
 * que antes solo sugería y, si el cliente ya dio todo, reserva y manda el link.
 *
 * En un canal de prueba la reserva y el link son SIMULADOS: en Aloha no se
 * escribe nada. En uno de verdad está apagado hasta que `BELIA_SOLA` diga «si»
 * (Aloha pide que una persona confirme cada cambio) y hoy ningún chat de
 * verdad pasa a `belia`.
 */
@Injectable()
export class AtiendeSolaService {
  private enviar: Enviar = () => Promise.resolve(false);
  private readonly enTurno = new Set<number>();
  /** Escribieron mientras contestaba: se mira de nuevo al terminar. */
  private readonly otraVez = new Set<number>();

  constructor(
    private readonly config: ConfigService,
    private readonly chats: ConversacionesRepository,
    private readonly sugerencias: SugerenciasService,
    private readonly reservas: ReservasDelChatService,
    private readonly pagos: PagoDeLaReservaService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(AtiendeSolaService.name);
  }

  /** La salida la tiene la bandeja, que conoce las llaves de cada canal. */
  conectar(enviar: Enviar): void {
    this.enviar = enviar;
    this.pagos.alCambiar = (empresa, chatId, r, que) =>
      this.novedad(empresa, chatId, r, que);
  }

  private atiende(canal: Canal | undefined, chat: Conversacion | null) {
    return (
      chat?.estado === 'belia' &&
      !!canal?.activo &&
      (canal.tipo === 'prueba' ||
        this.config.get<string>('BELIA_SOLA')?.trim() === 'si')
    );
  }

  private async leer(empresa: number, chatId: number) {
    const [chat, canales] = await Promise.all([
      this.chats.una(chatId, empresa),
      this.chats.canales(empresa),
    ]);
    const canal = canales.find((c) => c.id === chat?.canal_id);
    return this.atiende(canal, chat)
      ? { chat: chat as Conversacion, canal: canal as Canal }
      : null;
  }

  private quien(empresa: number): Quien {
    return { id: null, company_id: empresa, full_name: 'BelIA' };
  }

  protected esperar(ms: number): Promise<void> {
    return new Promise((listo) => setTimeout(listo, ms));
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
        `BelIA no pudo atender el chat ${chatId}: ${mensajeDe(error)}`,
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
      if (!espera) return;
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
          chatId,
          r.estado === 'sin_cupo'
            ? 'Se acabó el cupo de IA del mes: no pude contestar.'
            : 'No pude escribir la respuesta. Contéstale tú.',
        );
      // Pensar toma segundos: pudo escribir otra cosa o tomarlo una persona.
      const sigue = await this.leer(empresa, chatId);
      if (!sigue) return;
      const ultimo = loQueEspera(await this.chats.mensajes(chatId, empresa));
      if (ultimo?.id !== r.sugerencia.mensaje_id) continue;
      await this.contestar(empresa, sigue.canal, sigue.chat, r.sugerencia);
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
        chat.id,
        `No mandé mi respuesta: ${s.avisos.join('; ')}. Quedó como sugerencia.`,
      );

    let texto = s.texto;
    let porQue: string | null = null;
    if (s.accion === 'responder') {
      const lista = await this.pagos.guardada(empresa, chat.id);
      if (lista?.estado === 'preparada') {
        const hecha = await this.reservarYCobrar(empresa, canal, chat, lista);
        if ('texto' in hecha) texto = hecha.texto;
        else porQue = hecha.problema;
      }
    }

    if (!(await this.enviar(canal, chat, texto)))
      return this.pasar(
        empresa,
        chat.id,
        'Mi respuesta no salió. Contéstale tú.',
      );
    await this.sugerencias.alResponder(
      this.quien(empresa),
      chat.id,
      texto,
      texto === s.texto ? s.id : undefined,
    );
    // Al pasar, la nota con el resumen ya la dejó `alResponder`.
    if (porQue) await this.pasar(empresa, chat.id, porQue);
    else if (s.accion === 'pasar') await this.pasar(empresa, chat.id);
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
    const simulada = canal.tipo === 'prueba';
    const yo = this.quien(empresa);
    try {
      await this.reservas.reservar(yo, chat.id, lista.id, simulada);
      await this.pagos.crearLink(yo, chat.id, lista.id, simulada);
    } catch (error) {
      return { problema: `No terminé la reserva sola: ${mensajeDe(error)}` };
    }
    const r = await this.pagos.guardada(empresa, chat.id);
    return r?.estado === 'reservada' && r.link_pago
      ? { texto: avisoDeReserva(r) }
      : { problema: 'La reserva no quedó clara: revísala en Aloha.' };
  }

  /** El chat queda para una persona, sin leer y arriba. */
  private async pasar(empresa: number, chatId: number, nota?: string) {
    if (nota)
      await this.chats.anotar(chatId, empresa, nota, {
        id: null,
        nombre: 'BelIA',
      });
    await this.chats.cambiar(chatId, empresa, {
      estado: 'persona',
      pospuesta_hasta: null,
      sin_leer: 1,
    });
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
      const esta = await this.leer(empresa, chatId);
      if (!esta) return false;
      if (que === 'vencida')
        await this.pagos.liberar(this.quien(empresa), chatId, r.id);
      const texto = que === 'pagada' ? avisoDePago(r) : avisoDePlazoCumplido(r);
      if (!(await this.enviar(esta.canal, esta.chat, texto)))
        await this.pasar(empresa, chatId, `No le llegó este aviso: ${texto}`);
      return true;
    } catch (error) {
      this.logger.warn(
        `BelIA no avisó en el chat ${chatId}: ${mensajeDe(error)}`,
      );
      return false;
    }
  }
}
