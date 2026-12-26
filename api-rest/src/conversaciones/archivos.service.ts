import { BadRequestException, Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { PinoLogger } from 'nestjs-pino';
import { StorageService } from 'src/storage/storage.service';
import { ConversacionesRepository } from './conversaciones.repository';
import {
  mimeDelDocumento,
  mimePorDentro,
  nombreDeArchivo,
  type Documento,
} from './documento';
import type { Adjunto } from './meta/entrada';
import { MetaClient } from './meta/meta.client';

// LOS ARCHIVOS DEL CHAT (doc 28 §16, 22-12-2026). El enlace que manda Meta
// vence: la foto o el comprobante se copia al depósito privado.

/** De dónde se baja. El enlace viene en un aviso firmado por Meta, y aun así
 *  el motor solo va a los servidores de Meta. */
const DE_META = /(^|\.)(fbcdn\.net|fbsbx\.com|cdninstagram\.com)$/;
const TOPE_BYTES = 25 * 1024 * 1024;
const TOPE_MS = 30_000;
const SALTOS = 3;
/** Una historia o una publicación no es un archivo que mandó el cliente. */
const SE_COPIA = new Set([
  'image',
  'sticker',
  'audio',
  'video',
  'file',
  'anuncio',
]);

const EXTENSION: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'audio/mpeg': 'mp3',
  'audio/mp4': 'm4a',
  'audio/aac': 'aac',
  'audio/ogg': 'ogg',
  'audio/wav': 'wav',
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
  'application/pdf': 'pdf',
  'application/msword': 'doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
    'docx',
  'application/vnd.ms-excel': 'xls',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
};

export const esDeMeta = (enlace: string): boolean => {
  try {
    const u = new URL(enlace);
    if (u.protocol !== 'https:') return false;
    // La foto de un anuncio viene por aquí y salta a `fbcdn`.
    const deAnuncio =
      u.hostname === 'www.facebook.com' && u.pathname === '/ads/image/';
    return deAnuncio || DE_META.test(u.hostname);
  } catch {
    return false;
  }
};

/** Con un id (WhatsApp) hace falta la llave del canal para pedirlo. */
const faltaCopiar = (a: Adjunto, llave?: string) =>
  SE_COPIA.has(a.tipo) &&
  !a.ruta &&
  (a.id ? !!llave : !!a.url && esDeMeta(a.url));

@Injectable()
export class ArchivosDelChat {
  /** Los mensajes que este motor ya intentó: uno que falla se vuelve a
   *  probar cuando el motor parte de nuevo, no en cada lectura del chat. */
  private readonly intentados = new Set<number>();

  constructor(
    private readonly repo: ConversacionesRepository,
    private readonly storage: StorageService,
    private readonly meta: MetaClient,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(ArchivosDelChat.name);
  }

  /** Copia lo que falta de estos mensajes. Nunca corta a quien la llama. */
  async copiar(
    companyId: number,
    conversacionId: number,
    mensajes: { id: number; adjuntos: Adjunto[] }[],
    llave?: string,
  ): Promise<void> {
    for (const m of mensajes) {
      if (
        !m.adjuntos.some((a) => faltaCopiar(a, llave)) ||
        this.intentados.has(m.id)
      )
        continue;
      this.intentados.add(m.id);
      const rutas: string[] = [];
      try {
        const adjuntos: Adjunto[] = [];
        for (const a of m.adjuntos) {
          const ruta = faltaCopiar(a, llave)
            ? await this.guardar(companyId, conversacionId, a, llave)
            : null;
          if (ruta) rutas.push(ruta);
          adjuntos.push(ruta ? { ...a, ruta } : a);
        }
        // Si el cliente lo borró mientras se copiaba, tampoco queda aquí.
        if (
          rutas.length &&
          !(await this.repo.guardarAdjuntos(m.id, companyId, adjuntos))
        )
          await this.borrar(companyId, rutas);
      } catch (error) {
        this.logger.warn(
          `sin copiar los archivos del mensaje ${m.id}: ${(error as Error).message}`,
        );
      }
    }
  }

  private async guardar(
    companyId: number,
    conversacionId: number,
    a: Adjunto,
    llave?: string,
  ): Promise<string | null> {
    try {
      const conLlave = a.id ? llave : undefined;
      const enlace =
        a.id && conLlave
          ? await this.meta.enlaceDelArchivo(conLlave, a.id)
          : a.url;
      if (!enlace) throw new Error('Meta no dio el enlace');
      const { contenido, mime } = await this.bajar(enlace, conLlave);
      const { url } = await this.storage.guardarDelMotor(
        companyId,
        'conversaciones',
        String(conversacionId),
        `${randomUUID()}.${EXTENSION[mime]}`,
        contenido,
        mime,
      );
      return url;
    } catch (error) {
      this.logger.warn(`archivo del chat: ${(error as Error).message}`);
      return null;
    }
  }

  /** La foto o el PDF que el equipo subió para este chat (doc 28 §87). */
  async subido(
    companyId: number,
    conversacionId: number,
    { ruta, nombre }: { ruta: string; nombre: string },
  ): Promise<Documento> {
    const carpeta = `c${companyId}/conversaciones/${conversacionId}/`;
    if (!ruta.startsWith(carpeta) || ruta.includes('..'))
      throw new BadRequestException('Ese archivo no es de este chat.');
    const contenido = await this.repo.bajarPdf(ruta).catch(() => null);
    if (!contenido)
      throw new BadRequestException(
        'Ese archivo ya no está: adjúntalo otra vez.',
      );
    const mime = mimePorDentro(contenido);
    if (!mime) throw new BadRequestException('Tiene que ser JPG, PNG o PDF.');
    return { nombre: nombreDeArchivo(nombre, mime), contenido, mime, ruta };
  }

  /** La copia de lo que manda Eventia. */
  async guardarDocumento(
    companyId: number,
    conversacionId: number,
    d: Documento,
  ): Promise<string> {
    const { url } = await this.storage.guardarDelMotor(
      companyId,
      'conversaciones',
      String(conversacionId),
      d.nombre,
      d.contenido,
      mimeDelDocumento(d),
    );
    return url;
  }

  private async bajar(
    enlace: string,
    llave?: string,
  ): Promise<{ contenido: Buffer; mime: string }> {
    const signal = AbortSignal.timeout(TOPE_MS);
    let destino = enlace;
    for (let salto = 0; salto <= SALTOS; salto++) {
      if (!esDeMeta(destino)) throw new Error('el enlace no es de Meta');
      const r = await fetch(destino, {
        redirect: 'manual',
        signal,
        // Solo al primero, que lo dio Meta: a un salto no va la llave.
        ...(llave && salto === 0
          ? { headers: { Authorization: `Bearer ${llave}` } }
          : {}),
      });
      const siguiente = r.headers.get('location');
      if (r.status >= 300 && r.status < 400 && siguiente) {
        await r.body?.cancel();
        destino = new URL(siguiente, destino).toString();
        continue;
      }
      if (!r.ok || !r.body) throw new Error(`Meta respondió ${r.status}`);
      const mime = (r.headers.get('content-type') ?? '')
        .split(';')[0]
        .trim()
        .toLowerCase();
      if (!EXTENSION[mime]) {
        await r.body.cancel();
        throw new Error(`tipo sin guardar (${mime || 'sin tipo'})`);
      }
      const partes: Uint8Array[] = [];
      let bytes = 0;
      for await (const parte of r.body as unknown as AsyncIterable<Uint8Array>) {
        bytes += parte.length;
        if (bytes > TOPE_BYTES) throw new Error('pesa más de 25 MB');
        partes.push(parte);
      }
      return { contenido: Buffer.concat(partes), mime };
    }
    throw new Error('demasiadas vueltas');
  }

  async enlace(companyId: number, adjunto: Adjunto): Promise<string | null> {
    if (!adjunto.ruta) return adjunto.url;
    return (await this.storage.signedUrl(adjunto.ruta, companyId)).url;
  }

  async borrar(companyId: number, rutas: string[]): Promise<void> {
    for (const ruta of rutas) {
      const { deleted } = await this.storage.remove(ruta, companyId);
      if (!deleted) this.logger.warn('quedó un archivo sin borrar');
    }
  }
}
