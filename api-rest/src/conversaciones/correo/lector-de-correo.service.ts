import { Injectable, type OnModuleInit } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PinoLogger } from 'nestjs-pino';
import { mensajeDe } from 'src/logging/mensaje-de-error';
import { ConversacionesRepository } from '../conversaciones.repository';
import type { Adjunto } from '../meta/entrada';
import { AtiendeSolaService } from '../sola/atiende-sola.service';
import type { Canal } from '../tipos';
import { CorreoDelChat } from './correo-del-chat.service';
import { esDelCliente, type Buzon, type CorreoLeido } from './correo-leido';
import { CorreoRepository } from './correo.repository';
import { clasificar, quienEscribe } from './filtro';

/** Al conectar un buzón se traen los de estos días. */
const AL_CONECTAR_MS = 3 * 86_400_000;
/** Cada pasada repite un poco: un correo puede tardar en aparecer. */
const REPITE_MS = 10 * 60_000;
/** Lo que recién salió puede ser de Eventia y estar anotándose. */
const RECIEN_MS = 60_000;
/** Más viejo que esto, Bela no parte contestando sola. */
const FRESCO_MS = 24 * 3_600_000;
const TOPE_DEL_HILO = 30;
const CADA_MS = 2 * 60_000;

const adjuntosDe = (c: CorreoLeido): Adjunto[] =>
  c.archivos.map((a) => ({
    tipo: a.mime.startsWith('image/') ? 'image' : 'file',
    url: null,
    id: a.id,
    titulo: a.nombre,
    delCorreo: true,
  }));

/**
 * EL CORREO ENTRA A CONVERSACIONES (doc 28 §78). Lee cada buzón cada dos
 * minutos, sin marcar ni mover nada. Entra lo que es de un cliente; lo demás
 * se queda en el buzón y se ve en Canales.
 */
@Injectable()
export class LectorDeCorreo implements OnModuleInit {
  private ocupado = false;

  constructor(
    private readonly repo: CorreoRepository,
    private readonly chats: ConversacionesRepository,
    private readonly correo: CorreoDelChat,
    private readonly sola: AtiendeSolaService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(LectorDeCorreo.name);
  }

  /** En el laboratorio los relojes están apagados: el correo trae el suyo. */
  onModuleInit(): void {
    if (process.env.NODE_ENV === 'production') return;
    if (process.env.RAILWAY_SERVICE_NAME !== 'api-rest-pruebas') return;
    setInterval(() => void this.revisar(), CADA_MS).unref();
  }

  @Cron('30 */2 * * * *')
  async revisar(): Promise<void> {
    if (this.ocupado) return;
    this.ocupado = true;
    try {
      for (const canal of await this.repo.canales()) await this.leer(canal);
    } catch (error) {
      this.logger.warn(`lector de correo: ${mensajeDe(error)}`);
    } finally {
      this.ocupado = false;
    }
  }

  /** Un buzón que falla no frena a los demás, y se ve en Canales. */
  async leer(canal: Canal & { leido_hasta: string | null }): Promise<void> {
    const parte = new Date();
    const desde = canal.leido_hasta
      ? Date.parse(canal.leido_hasta) - REPITE_MS
      : parte.getTime() - AL_CONECTAR_MS;
    try {
      const buzon = this.correo.buzon(canal);
      const nuevos = await buzon.nuevos(new Date(desde));
      const vistos = await this.repo.yaRevisados(
        canal,
        nuevos.filter((c) => c.sentido === 'entra').map((c) => c.id),
      );
      for (const c of nuevos)
        if (!vistos.has(c.id)) await this.uno(canal, buzon, c);
      await this.repo.leidoHasta(canal, parte);
    } catch (error) {
      this.logger.warn(`correo de ${canal.id_externo}: ${mensajeDe(error)}`);
      await this.repo.anotarError(
        canal,
        `No se pudo leer el buzón: ${mensajeDe(error)}`,
      );
    }
  }

  private async uno(canal: Canal, buzon: Buzon, c: CorreoLeido): Promise<void> {
    const chat = await this.repo.chatDelHilo(canal, c.hilo);
    if (c.sentido === 'sale') {
      // Lo que contestó el equipo desde su correo aparece en el chat.
      if (chat && Date.now() - Date.parse(c.fecha) > RECIEN_MS)
        await this.guardar(canal, c);
      return;
    }
    let v = clasificar(c);
    if (chat && v.clase === 'rebote') {
      await this.noLlego(canal, chat);
    } else if (v.clase === 'duda' || (chat && v.clase === 'publicidad')) {
      const nuestro =
        chat !== null ||
        (await buzon.hilo(c.hilo)).some(
          (x) => x.sentido === 'sale' && esDelCliente(x),
        );
      if (nuestro)
        v = { clase: 'cliente', motivo: 'Sigue un hilo que ya respondimos' };
    }
    if (v.clase === 'cliente') await this.entra(canal, buzon, c, chat);
    await this.repo.revisado(canal, c, v);
  }

  private async entra(
    canal: Canal,
    buzon: Buzon,
    c: CorreoLeido,
    chat: number | null,
  ): Promise<void> {
    // Un hilo que no se conocía entra entero: Bela y el equipo lo necesitan.
    const antes = chat
      ? []
      : (await buzon.hilo(c.hilo))
          .filter(
            (x) => x.id !== c.id && Date.parse(x.fecha) < Date.parse(c.fecha),
          )
          .slice(-TOPE_DEL_HILO);
    for (const x of antes) await this.guardar(canal, x);
    const r = await this.guardar(canal, c);
    if (!r) return;
    await this.repo.ponerSobre(canal, r.conversacion_id, {
      asunto: c.asunto.replace(/^(\s*(re|rv|fwd?|res)\s*:)+/i, '').trim(),
      contacto_correo: quienEscribe(c),
      contacto_nombre: this.comoSeLlama(c),
    });
    if (r.nuevo && Date.now() - Date.parse(c.fecha) < FRESCO_MS)
      void this.sola.alLlegar(canal.company_id, r.conversacion_id);
  }

  /** Un formulario llega a nombre de la página: vale el correo de la persona. */
  private comoSeLlama(c: CorreoLeido): string {
    const suyo = quienEscribe(c) === c.de.toLowerCase();
    return (suyo && c.nombre) || quienEscribe(c);
  }

  private async guardar(canal: Canal, c: CorreoLeido) {
    if (!esDelCliente(c)) return null;
    return this.chats.recibir(canal, {
      contacto: c.hilo,
      id: c.id,
      sentido: c.sentido,
      texto: c.texto || null,
      adjuntos: adjuntosDe(c),
      enviadoEn: c.fecha,
    });
  }

  private async noLlego(canal: Canal, chat: number): Promise<void> {
    await this.chats.anotar(
      chat,
      canal.company_id,
      'El último correo no le llegó: su dirección lo rechazó.',
      { id: null, nombre: 'Eventia' },
    );
    await this.chats.cambiar(chat, canal.company_id, {
      estado: 'persona',
      espera_equipo_en: new Date().toISOString(),
      sin_leer: 1,
    });
  }
}
