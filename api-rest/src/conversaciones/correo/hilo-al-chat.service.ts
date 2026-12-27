import { Injectable } from '@nestjs/common';
import { ConversacionesRepository } from '../conversaciones.repository';
import { CorreoDelChat } from './correo-del-chat.service';
import { esDelCliente } from './correo-leido';
import { CorreoRepository } from './correo.repository';
import { adjuntosDe, TOPE_DEL_HILO } from './lector-de-correo.service';

export interface CorreoQueSalio {
  buzon: string;
  hilo: string;
  /** El id con que queda en Enviados: el lector no lo repite. */
  id: string;
  asunto: string;
  texto: string;
  para: string;
  copia: string[];
  nombre: string | null;
  autor: { id: string; nombre: string };
}

/**
 * Un correo que Eventia mandó por su cuenta abre su chat (doc 28 §91). El
 * lector solo sigue los hilos que ya tienen uno: sin esto, no se vería hasta
 * que el cliente contestara.
 */
@Injectable()
export class HiloAlChat {
  constructor(
    private readonly repo: CorreoRepository,
    private readonly chats: ConversacionesRepository,
    private readonly correo: CorreoDelChat,
  ) {}

  /** El chat, o null si ese buzón no se atiende en Comunicaciones. */
  async abrir(companyId: number, c: CorreoQueSalio): Promise<number | null> {
    const canal = (await this.repo.canales()).find(
      (x) => x.company_id === companyId && x.id_externo === c.buzon,
    );
    if (!canal) return null;
    const estaba = await this.repo.chatDelHilo(canal, c.hilo);
    if (!estaba && !c.hilo.startsWith('ensayo-')) {
      const antes = (await this.correo.buzon(canal).hilo(c.hilo))
        .filter((x) => x.id !== c.id && esDelCliente(x))
        .slice(-TOPE_DEL_HILO);
      for (const x of antes)
        await this.chats.recibir(canal, {
          contacto: c.hilo,
          id: x.id,
          sentido: x.sentido,
          texto: x.texto || null,
          adjuntos: adjuntosDe(x),
          enviadoEn: x.fecha,
        });
    }
    const { conversacion_id: chat } = await this.chats.recibir(canal, {
      contacto: c.hilo,
      id: c.id,
      sentido: 'sale',
      texto: c.texto,
      adjuntos: [],
      enviadoEn: new Date().toISOString(),
    });
    await this.repo.ponerAutor(canal, chat, c.id, c.autor);
    await this.repo.ponerSobre(canal, chat, {
      copia: c.copia,
      ...(!estaba && {
        asunto: c.asunto.replace(/^(\s*(re|rv|fwd?|res)\s*:)+/i, '').trim(),
        contacto_correo: c.para,
        contacto_nombre: c.nombre ?? c.para,
      }),
    });
    return chat;
  }
}
