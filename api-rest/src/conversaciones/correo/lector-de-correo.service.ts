import { Injectable, type OnModuleInit } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PinoLogger } from 'nestjs-pino';
import { mensajeDe } from 'src/logging/mensaje-de-error';
import { ConversacionesRepository } from '../conversaciones.repository';
import type { Adjunto } from '../meta/entrada';
import { AtiendeSolaService } from '../sola/atiende-sola.service';
import type { Canal } from '../tipos';
import { carpetaDe } from './carpeta';
import { BUZONES, CorreoDelChat } from './correo-del-chat.service';
import { esDelCliente, type Buzon, type CorreoLeido } from './correo-leido';
import { CorreoRepository } from './correo.repository';
import { clasificar, quienEscribe, traeClientes } from './filtro';

/** Al conectar un buzón se traen los de estos días. */
const AL_CONECTAR_MS = 3 * 86_400_000;
/** Cada pasada repite un poco: un correo puede tardar en aparecer. */
const REPITE_MS = 10 * 60_000;
/** Lo que recién salió puede ser de Eventia y estar anotándose. */
const RECIEN_MS = 60_000;
/** Más viejo que esto, Bela no parte contestando sola. */
const FRESCO_MS = 24 * 3_600_000;
export const TOPE_DEL_HILO = 30;
/** Un cierre por error se alcanza a deshacer antes de mover el correo. */
const ESPERA_AL_CERRAR_MS = 5 * 60_000;
/** Pasado un día sin poder guardarlo, se queda en la bandeja. */
const SE_INSISTE_MS = 24 * 3_600_000;
const CADA_MS = 2 * 60_000;

export const adjuntosDe = (c: CorreoLeido): Adjunto[] =>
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
      const canales = await this.repo.canales();
      const conectados = canales.map((c) => c.id_externo);
      for (const canal of canales) await this.leer(canal, conectados);
    } catch (error) {
      this.logger.warn(`lector de correo: ${mensajeDe(error)}`);
    } finally {
      this.ocupado = false;
    }
  }

  /** Un buzón que falla no frena a los demás, y se ve en Canales. */
  async leer(
    canal: Canal & { leido_hasta: string | null },
    conectados: string[] = [],
  ): Promise<void> {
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
        if (!vistos.has(c.id)) await this.uno(canal, buzon, c, conectados);
      await this.repo.leidoHasta(canal, parte);
      await this.guardarCerrados(canal, buzon);
    } catch (error) {
      this.logger.warn(`correo de ${canal.id_externo}: ${mensajeDe(error)}`);
      await this.repo.anotarError(
        canal,
        `No se pudo leer el buzón: ${mensajeDe(error)}`,
      );
    }
  }

  /** El mismo correo en dos buzones sería el mismo cliente en dos chats, con
   *  dos respuestas: entra por el primero de la lista. */
  private entraPorOtro(canal: Canal, c: CorreoLeido, conectados: string[]) {
    return BUZONES.slice(0, BUZONES.indexOf(canal.id_externo)).find(
      (b) =>
        conectados.includes(b) && [...c.para, ...(c.copia ?? [])].includes(b),
    );
  }

  private async uno(
    canal: Canal,
    buzon: Buzon,
    c: CorreoLeido,
    conectados: string[],
  ): Promise<void> {
    const chat = await this.repo.chatDelHilo(canal, c.hilo);
    if (c.sentido === 'sale') {
      // Lo que contestó el equipo desde su correo aparece en el chat.
      if (chat && Date.now() - Date.parse(c.fecha) > RECIEN_MS) {
        await this.guardar(canal, c);
        // Se contesta sobre este: si sumó o sacó a alguien, el chat lo dice.
        const a = (await this.chats.una(chat, canal.company_id))
          ?.contacto_correo;
        if (a && esDelCliente(c))
          await this.repo.ponerSobre(canal, chat, {
            copia: this.correo.aQuienMas(c, a),
          });
      }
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
    const otro = chat ? undefined : this.entraPorOtro(canal, c, conectados);
    if (v.clase === 'cliente' && otro)
      v = { clase: 'aviso', motivo: `Entró por ${otro}` };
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
      copia: this.correo.aQuienMas(c, quienEscribe(c)),
      // Volvió a escribir: su correo está otra vez en la bandeja.
      carpeta: null,
    });
    if (r.nuevo && Date.now() - Date.parse(c.fecha) < FRESCO_MS)
      void this.sola.alLlegar(canal.company_id, r.conversacion_id);
  }

  /** Un formulario llega a nombre de la página: vale el «Nombre:» que puso la
   *  persona o, si no, su correo. */
  private comoSeLlama(c: CorreoLeido): string {
    const puesto = traeClientes(c.de)
      ? /^\s*nombre( completo)?\s*:\s*(\S.{0,79})$/im.exec(c.texto)?.[2].trim()
      : undefined;
    if (puesto) return puesto;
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

  /** Al cerrar un chat, su correo sale de la bandeja a su carpeta. */
  private async guardarCerrados(canal: Canal, buzon: Buzon): Promise<void> {
    const empresa = canal.company_id;
    for (const chat of await this.repo.porGuardar(canal)) {
      const cierre = await this.chats.ultimoCierre(chat.id, empresa);
      const hace = cierre
        ? Date.now() - Date.parse(cierre.created_at)
        : SE_INSISTE_MS;
      if (hace < ESPERA_AL_CERRAR_MS) continue;
      try {
        const [mensajes, cliente] = await Promise.all([
          this.chats.mensajes(chat.id, empresa),
          chat.client_id ? this.chats.cliente(chat.client_id, empresa) : null,
        ]);
        const persona = chat.contacto_correo ?? '';
        const donde = await buzon.guardar(
          chat.contacto_id_externo,
          persona,
          carpetaDe(canal.id_externo, {
            persona,
            asunto: chat.asunto ?? '',
            texto: mensajes
              .filter((m) => m.sentido === 'entra')
              .map((m) => m.texto ?? '')
              .join('\n'),
            motivo: cierre?.motivo ?? '',
            tipoDeCliente: cliente?.client_type ?? null,
            reservo: !!chat.etiquetas?.includes('reservo_cabana'),
          }),
        );
        await this.repo.guardadoEn(canal, chat.id, donde ?? '');
      } catch (error) {
        this.logger.warn(
          `sin guardar el correo del chat ${chat.id}: ${mensajeDe(error)}`,
        );
        if (hace >= SE_INSISTE_MS)
          await this.repo.guardadoEn(canal, chat.id, '');
      }
    }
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
      vuelve_a: null,
      espera_equipo_en: new Date().toISOString(),
      sin_leer: 1,
    });
  }
}
