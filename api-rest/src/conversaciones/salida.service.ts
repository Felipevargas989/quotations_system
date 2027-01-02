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
import { CorreoDelChat } from './correo/correo-del-chat.service';
import { esFoto, type Documento } from './documento';
import { resumenDe } from './meta/entrada';
import { ErrorDeMeta, MetaClient } from './meta/meta.client';
import { prometeQueOtroResponde } from './promete';

export type { Documento } from './documento';

/** Una aprobada por Meta: el texto es cómo la lee el cliente (§63). */
export interface ConPlantilla {
  nombre: string;
  datos: string[];
}

/** LO QUE SALE por un canal: lo escribe una persona, o BelIA sin `user`. */
@Injectable()
export class SalidaDelChat {
  constructor(
    private readonly config: ConfigService,
    private readonly repo: ConversacionesRepository,
    private readonly meta: MetaClient,
    private readonly archivos: ArchivosDelChat,
    readonly correo: CorreoDelChat,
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
    plantilla?: ConPlantilla,
  ): Promise<string | null> {
    const { id } = conversacion;
    const empresa = canal.company_id;
    // La copia va antes: lo que recibió el cliente tiene que quedar.
    const adjuntos = documento
      ? [
          {
            tipo: esFoto(documento) ? 'image' : 'file',
            titulo: documento.nombre,
            url: null,
            ruta:
              documento.ruta ??
              (await this.archivos.guardarDocumento(empresa, id, documento)),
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
        : { id: null, nombre: 'Bela' },
      user ? 'persona' : 'belia',
    );
    if (adjuntos.length)
      await this.repo.guardarAdjuntos(mensajeId, empresa, adjuntos);

    let idExterno: string;
    try {
      idExterno = plantilla
        ? await this.mandarPlantilla(canal, conversacion, plantilla)
        : await this.mandar(canal, conversacion, texto, documento);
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
    // Si el cliente escribió mientras salía, lo suyo es lo último (§83).
    const escribio = (await this.repo.mensajes(id, empresa)).some(
      (m) => m.sentido === 'entra' && m.id > mensajeId,
    );
    await this.repo.cambiar(id, empresa, {
      ...(!escribio && {
        ultimo_mensaje: resumenDe(texto, adjuntos),
        ultimo_mensaje_en: new Date().toISOString(),
        ultimo_sentido: 'sale' as const,
        sin_leer: 0,
      }),
      pospuesta_hasta: null,
      escribe_en: null,
      // «Un ejecutivo la atiende» no es la respuesta: sigue pendiente (§104).
      ...(user && {
        espera_equipo_en: prometeQueOtroResponde(texto)
          ? (conversacion.espera_equipo_en ?? new Date().toISOString())
          : null,
      }),
      // Responde una persona: el chat es suyo y BelIA deja de contestar.
      ...(user && conversacion.estado !== 'persona'
        ? { estado: 'persona' }
        : {}),
    });
    return null;
  }

  private async mandarPlantilla(
    canal: Canal,
    conversacion: Conversacion,
    { nombre, datos }: ConPlantilla,
  ): Promise<string> {
    if (canal.tipo === 'prueba') return `prueba-${randomUUID()}`;
    try {
      return await this.meta.enviarPlantilla(
        this.llaveDe(canal),
        canal.id_externo,
        conversacion.contacto_id_externo,
        nombre,
        datos,
      );
    } catch (error) {
      if (error instanceof ErrorDeMeta && error.codigo === 132001)
        throw new ErrorDeMeta(
          'Meta todavía no aprueba esa plantilla para este número.',
          error.codigo,
        );
      throw error;
    }
  }

  private async mandar(
    canal: Canal,
    conversacion: Conversacion,
    texto: string,
    documento?: Documento,
  ): Promise<string> {
    // El canal de ensayo no sale a ninguna parte.
    if (canal.tipo === 'prueba') return `prueba-${randomUUID()}`;
    if (canal.tipo === 'correo')
      return this.correo.responder(canal, conversacion, texto, documento);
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
    const llave = this.llaveDe(canal);
    const pagina = canal.pagina_id ?? canal.id_externo;
    return documento
      ? this.meta.enviarConArchivo(
          llave,
          pagina,
          contacto,
          documento,
          texto,
          canal.tipo,
        )
      : this.meta.enviar(llave, pagina, contacto, texto, canal.tipo);
  }
}
