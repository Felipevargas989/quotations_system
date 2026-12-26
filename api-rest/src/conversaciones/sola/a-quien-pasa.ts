import { Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { PermisosService } from 'src/auth/permisos.service';
import { mensajeDe } from 'src/logging/mensaje-de-error';
import {
  ConversacionesRepository,
  type Canal,
} from '../conversaciones.repository';

/** A quién le queda un chat que Bela no puede resolver (doc 28 §75 y §83):
 *  siempre a una persona con nombre, la que dice el canal. */
@Injectable()
export class AQuienPasa {
  constructor(
    private readonly chats: ConversacionesRepository,
    private readonly permisos: PermisosService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(AQuienPasa.name);
  }

  /** Lo que Bela no sabe o no puede hacer: en Valle del Sol, Recepción. */
  async asignar(empresa: number, canal: Canal, chatId: number): Promise<void> {
    await this.dejar(empresa, canal, chatId, [canal.pasa_a]);
  }

  /** Una empresa o una cotización grande. Si ya se la había dejado a
   *  Recepción, cambia de manos; a otra persona no se la quita. */
  async asignarEmpresa(
    empresa: number,
    canal: Canal,
    chatId: number,
  ): Promise<void> {
    await this.dejar(
      empresa,
      canal,
      chatId,
      [canal.empresas_a, canal.pasa_a],
      canal.pasa_a,
    );
  }

  /** A la primera que siga viendo el canal. Si no hay ninguna o algo falla, el
   *  chat igual espera respuesta, sin asignar. */
  private async dejar(
    empresa: number,
    canal: Canal,
    chatId: number,
    candidatas: (string | null | undefined)[],
    enLugarDe?: string | null,
  ): Promise<void> {
    if (!candidatas.some(Boolean)) return;
    try {
      const ven = await this.permisos.quienesVenElCanal(empresa, canal);
      const quien = candidatas
        .map((id) => ven.find((p) => p.id === id))
        .find(Boolean);
      if (quien)
        await this.chats.tomarSiEstaLibre(
          chatId,
          empresa,
          { id: quien.id, nombre: quien.nombre },
          enLugarDe,
        );
    } catch (error) {
      this.logger.warn(`chat ${chatId} sin asignar: ${mensajeDe(error)}`);
    }
  }
}
