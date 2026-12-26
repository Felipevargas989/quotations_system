import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import { StorageService } from 'src/storage/storage.service';
import { ConversacionesRepository } from '../conversaciones.repository';
import type { Documento } from '../documento';
import type { Adjunto } from '../meta/entrada';
import { ErrorDeMeta } from '../meta/meta.client';
import { correoDeVerdad } from '../simulado';
import type { Canal, Conversacion, Mensaje } from '../tipos';
import { BuzonDeGmail } from './buzon-gmail';
import { BuzonDeOutlook } from './buzon-outlook';
import { copiaDe } from './carpeta';
import {
  esDelCliente,
  esNuestra,
  type Buzon,
  type CorreoLeido,
} from './correo-leido';
import { CorreoRepository } from './correo.repository';
import { esDeMaquina, quienEscribe, traeClientes } from './filtro';
import { comoCorreo } from './redactar';

/** Las llaves de los buzones son de Valle del Sol: ninguna otra empresa los
 *  puede conectar. */
export const EMPRESA_DE_LOS_BUZONES = 1;
/** Los que se atienden en Conversaciones (Felipe, 26-12-2026). felipe@ y
 *  pagos@ quedan fuera a propósito. El orden manda: un correo que llegó a
 *  varios entra solo por el primero. */
export const BUZONES = [
  'reservas@valledelsolquillon.cl',
  'contacto@valledelsolquillon.cl',
  'recepcion@valledelsolquillon.cl',
  'complejovalledelsol@gmail.com',
  'camila@valledelsolquillon.cl',
];
/** De una persona: lo ve quien entra a Eventia con ese correo y nadie más. */
export const PERSONALES = ['camila@valledelsolquillon.cl'];
const DE_GMAIL = /@gmail\.com$/;

const TOPE_DEL_ARCHIVO = 25 * 1024 * 1024;

/** Los buzones y lo que se hace con ellos desde un chat (doc 28 §78). */
@Injectable()
export class CorreoDelChat {
  private readonly buzones = new Map<string, Buzon>();

  constructor(
    private readonly repo: CorreoRepository,
    private readonly chats: ConversacionesRepository,
    private readonly storage: StorageService,
  ) {}

  /** Los que tienen su llave puesta en el motor. */
  conLlave(direccion: string): boolean {
    const hay = (...n: string[]) => n.every((k) => process.env[k]?.trim());
    return DE_GMAIL.test(direccion)
      ? hay('GMAIL_CLIENT_ID', 'GMAIL_CLIENT_SECRET', 'GMAIL_REFRESH_TOKEN')
      : hay('MS_CLIENT_SECRET');
  }

  buzon(canal: Pick<Canal, 'company_id' | 'id_externo'>): Buzon {
    const d = canal.id_externo;
    if (canal.company_id !== EMPRESA_DE_LOS_BUZONES || !BUZONES.includes(d))
      throw new ErrorDeMeta('Ese buzón no se atiende en Comunicaciones.');
    if (!this.conLlave(d))
      throw new ErrorDeMeta(`Falta la llave de ${d} en el servidor.`);
    let b = this.buzones.get(d);
    if (!b) {
      b = this.abrir(d);
      this.buzones.set(d, b);
    }
    return b;
  }

  protected abrir(direccion: string): Buzon {
    const escribe = correoDeVerdad();
    return DE_GMAIL.test(direccion)
      ? new BuzonDeGmail(
          direccion,
          {
            id: process.env.GMAIL_CLIENT_ID?.trim() ?? '',
            secreto: process.env.GMAIL_CLIENT_SECRET?.trim() ?? '',
            refresco: process.env.GMAIL_REFRESH_TOKEN?.trim() ?? '',
          },
          escribe,
        )
      : new BuzonDeOutlook(direccion, escribe);
  }

  /** Los de afuera que van en copia al contestar ese correo. */
  aQuienMas(sobre: CorreoLeido, para: string): string[] {
    return traeClientes(sobre.de)
      ? []
      : copiaDe(sobre, para, esNuestra, esDeMaquina);
  }

  /** Contesta en el hilo, sobre su último correo. Si llegó o salió algo que
   *  el chat todavía no muestra, no manda: quien contesta no lo leyó. */
  async responder(
    canal: Canal,
    chat: Conversacion,
    texto: string,
    pdf?: Documento,
  ): Promise<string> {
    if (!correoDeVerdad()) return `ensayo-${randomUUID()}`;
    const buzon = this.buzon(canal);
    try {
      const [todo, guardados] = await Promise.all([
        buzon.hilo(chat.contacto_id_externo),
        this.repo.guardados(canal.company_id, chat.id),
      ]);
      const hilo = todo.filter(esDelCliente);
      const ultimo = hilo.at(-1);
      const sobre = hilo.filter((c) => guardados.has(c.id)).at(-1);
      if (!ultimo || !sobre)
        throw new ErrorDeMeta('Ese hilo ya no está en el buzón.');
      // Un rebote o un «estoy de vacaciones» no está en el chat, y no frena.
      if (
        ultimo !== sobre &&
        !(await this.repo.yaRevisados(canal, [ultimo.id])).has(ultimo.id)
      )
        throw new ErrorDeMeta(
          'Hay un correo más nuevo en este hilo. Léelo y vuelve a responder.',
        );
      const para =
        chat.contacto_correo ??
        quienEscribe(hilo.filter((c) => c.sentido === 'entra').at(-1) ?? sobre);
      if (esNuestra(para))
        throw new ErrorDeMeta('No se sabe a qué correo contestarle.');
      return await buzon.responder({
        sobre,
        para,
        copia: this.aQuienMas(sobre, para),
        html: comoCorreo(texto),
        pdf,
      });
    } catch (error) {
      if (error instanceof ErrorDeMeta) throw error;
      throw new ErrorDeMeta(`El correo no salió: ${(error as Error).message}`);
    }
  }

  /** El correo tal como llegó, para «Ver correo completo». */
  async completo(
    canal: Canal,
    chat: Conversacion,
    mensaje: number,
  ): Promise<{ html: string }> {
    const id =
      canal.tipo === 'correo'
        ? await this.repo.idDelMensaje(canal.company_id, chat.id, mensaje)
        : null;
    if (!id || id.startsWith('ensayo-'))
      throw new NotFoundException('Ese mensaje no tiene un correo que abrir.');
    try {
      return { html: await this.buzon(canal).completo(id) };
    } catch (error) {
      throw new BadRequestException(
        `No se pudo abrir el correo: ${(error as Error).message}`,
      );
    }
  }

  /** El adjunto listo para abrir. El de un correo se copia al depósito
   *  privado recién cuando alguien lo abre. */
  async conCopia(
    { canal, conversacion: chat }: { canal: Canal; conversacion: Conversacion },
    mensaje: Pick<Mensaje, 'id' | 'adjuntos'> | undefined,
    cual: number,
  ): Promise<Adjunto | undefined> {
    const a = mensaje?.adjuntos[cual];
    if (canal.tipo !== 'correo' || !mensaje || !a?.id || a.ruta) return a;
    const ruta = await this.copiarArchivo(canal, chat, mensaje.id, {
      id: a.id,
      nombre: a.titulo ?? 'Archivo',
    });
    const copiado = { ...a, ruta };
    await this.chats.guardarAdjuntos(
      mensaje.id,
      canal.company_id,
      mensaje.adjuntos.map((x) => (x === a ? copiado : x)),
    );
    return copiado;
  }

  private async copiarArchivo(
    canal: Canal,
    chat: Conversacion,
    mensaje: number,
    archivo: { id: string; nombre: string },
  ): Promise<string> {
    const id = await this.repo.idDelMensaje(canal.company_id, chat.id, mensaje);
    if (!id) throw new NotFoundException('Ese archivo ya no está.');
    const contenido = await this.buzon(canal).archivo(id, archivo.id);
    if (!contenido.length || contenido.length > TOPE_DEL_ARCHIVO)
      throw new BadRequestException('Ese archivo es muy grande para abrirlo.');
    const { url } = await this.storage.guardarDelMotor(
      canal.company_id,
      'conversaciones',
      String(chat.id),
      archivo.nombre,
      contenido,
      mimeDe(archivo.nombre),
    );
    return url;
  }
}

const MIMES: Record<string, string> = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};
/** Por el nombre, de una lista corta: el tipo que dice el correo lo elige
 *  quien lo mandó, y una página web se ejecutaría al abrirla. */
export const mimeDe = (nombre: string): string =>
  MIMES[nombre.split('.').pop()?.toLowerCase() ?? ''] ??
  'application/octet-stream';
