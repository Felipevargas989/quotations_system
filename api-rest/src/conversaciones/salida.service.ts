import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import { descifrar } from 'src/aloha/conector/cifrado';
import type { User } from 'src/users/entities/user.entity';
import { ArchivosDelChat } from './archivos.service';
import {
  ConversacionesRepository,
  type Canal,
  type Conversacion,
} from './conversaciones.repository';
import { resumenDe } from './meta/entrada';
import { ErrorDeMeta, MetaClient } from './meta/meta.client';

/** Un PDF que se manda por el chat. */
export interface Documento {
  nombre: string;
  contenido: Buffer;
}

/** Por dónde se pueden mandar documentos. */
export const mandaDocumentos = (canal: Pick<Canal, 'tipo'>): boolean =>
  canal.tipo !== 'instagram';

/** Por dónde se manda una cotización: su aviso y su nota son de WhatsApp. */
export const cotizaPorAqui = (canal: Pick<Canal, 'tipo'>): boolean =>
  canal.tipo === 'whatsapp' || canal.tipo === 'prueba';

/** LO QUE SALE por un canal: lo escribe una persona, o BelIA sin `user`. */
@Injectable()
export class SalidaDelChat {
  constructor(
    private readonly config: ConfigService,
    private readonly repo: ConversacionesRepository,
    private readonly meta: MetaClient,
    private readonly archivos: ArchivosDelChat,
  ) {}

  llaveDe(canal: Canal): string {
    const secreto = (this.config.get<string>('META_APP_SECRET') ?? '').trim();
    if (!canal.llave_cifrada || !secreto)
      throw new ErrorDeMeta('El canal no está conectado.');
    try {
      return descifrar(canal.llave_cifrada, secreto);
    } catch {
      throw new ErrorDeMeta(
        'No se pudo leer la llave guardada. Hay que volver a conectar el canal.',
      );
    }
  }

  /** Anota, manda y pone al día el chat. Devuelve por qué no salió, o null
   *  si salió. */
  async salir(
    canal: Canal,
    conversacion: Conversacion,
    texto: string,
    user: Pick<User, 'id' | 'full_name'> | null,
    documento?: Documento,
  ): Promise<string | null> {
    const { id } = conversacion;
    const empresa = canal.company_id;
    // La copia va antes: lo que recibió el cliente tiene que quedar.
    const adjuntos = documento
      ? [
          {
            tipo: 'file',
            titulo: documento.nombre,
            url: null,
            ruta: await this.archivos.guardarDocumento(empresa, id, documento),
          },
        ]
      : [];
    // Primero queda anotado: si el motor se cae a medio camino, se ve.
    const mensajeId = await this.repo.anotarSalida(
      empresa,
      id,
      texto,
      user
        ? { id: user.id, nombre: user.full_name }
        : { id: null, nombre: 'BelIA' },
      user ? 'persona' : 'belia',
    );
    if (adjuntos.length)
      await this.repo.guardarAdjuntos(mensajeId, empresa, adjuntos);

    let idExterno: string;
    try {
      idExterno = await this.mandar(canal, conversacion, texto, documento);
    } catch (error) {
      if (!(error instanceof ErrorDeMeta)) throw error;
      await this.repo.marcarFallo(mensajeId, error.message);
      if (error.codigo === 190)
        await this.repo.cambiarCanal(canal.id, empresa, {
          ultimo_error: error.message,
        });
      return error.message;
    }

    await this.repo.marcarEnviado(mensajeId, id, idExterno);
    await this.repo.cambiar(id, empresa, {
      ultimo_mensaje: resumenDe(texto, adjuntos),
      ultimo_mensaje_en: new Date().toISOString(),
      ultimo_sentido: 'sale',
      sin_leer: 0,
      pospuesta_hasta: null,
      escribe_en: null,
      ...(user && { espera_equipo_en: null }),
      // Responde una persona: el chat es suyo y BelIA deja de contestar.
      ...(user && conversacion.estado !== 'persona'
        ? { estado: 'persona' }
        : {}),
    });
    return null;
  }

  private async mandar(
    canal: Canal,
    conversacion: Conversacion,
    texto: string,
    documento?: Documento,
  ): Promise<string> {
    // El canal de ensayo no sale a ninguna parte.
    if (canal.tipo === 'prueba') return `prueba-${randomUUID()}`;
    const contacto = conversacion.contacto_id_externo;
    if (canal.tipo === 'whatsapp')
      return documento
        ? this.meta.enviarDocumento(
            this.llaveDe(canal),
            canal.id_externo,
            contacto,
            documento,
            texto,
          )
        : this.meta.enviarWhatsapp(
            this.llaveDe(canal),
            canal.id_externo,
            contacto,
            texto,
          );
    if (documento && !mandaDocumentos(canal))
      throw new ErrorDeMeta('Por este canal no se mandan archivos.');
    const llave = this.llaveDe(canal);
    const pagina = canal.pagina_id ?? canal.id_externo;
    return documento
      ? this.meta.enviarConArchivo(llave, pagina, contacto, documento, texto)
      : this.meta.enviar(llave, pagina, contacto, texto);
  }
}
