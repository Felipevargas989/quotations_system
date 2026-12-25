import { Logger } from '@nestjs/common';
import type {
  Canal,
  Conversacion,
  ConversacionesRepository,
} from './conversaciones.repository';
import type { MetaClient } from './meta/meta.client';
import type { SalidaDelChat } from './salida.service';

/** CÓMO SE LLAMA QUIEN ESCRIBE (doc 28 §39). WhatsApp lo trae en el aviso; en
 *  los demás se pide a Meta. Nunca corta a quien lo llama. */
export class NombreDelContacto {
  private readonly logger = new Logger(NombreDelContacto.name);
  /** Un chat abierto se lee cada pocos segundos: se pide una vez. */
  private readonly pedidos = new Set<number>();

  constructor(
    private readonly repo: ConversacionesRepository,
    private readonly meta: MetaClient,
    private readonly salida: SalidaDelChat,
  ) {}

  async poner(
    canal: Canal,
    id: number,
    contacto: string,
    delAviso?: string | null,
  ): Promise<void> {
    try {
      const nombre =
        canal.tipo === 'whatsapp'
          ? delAviso
          : await this.meta.nombreDe(
              this.salida.llaveDe(canal),
              canal.tipo,
              contacto,
            );
      if (nombre)
        await this.repo.cambiar(id, canal.company_id, {
          contacto_nombre: nombre,
        });
    } catch (error) {
      this.logger.warn(
        `sin el nombre del contacto en ${canal.tipo}: ${(error as Error).message}`,
      );
    }
  }

  /** El que quedó sin nombre cuando llegó, o solo con su usuario de Instagram:
   *  si ya nos escribió, Meta puede dar el nombre. */
  async alAbrir(canal: Canal, c: Conversacion): Promise<void> {
    const sePide = canal.tipo === 'messenger' || canal.tipo === 'instagram';
    const falta =
      !/[\p{L}\p{N}]/u.test(c.contacto_nombre ?? '') ||
      (c.contacto_nombre?.startsWith('@') && !!c.ultimo_del_cliente_en);
    if (!sePide || !falta || !canal.activo || this.pedidos.has(c.id)) return;
    this.pedidos.add(c.id);
    await this.poner(canal, c.id, c.contacto_id_externo);
  }
}
