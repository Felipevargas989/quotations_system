import { Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { PermisosService } from 'src/auth/permisos.service';
import { mensajeDe } from 'src/logging/mensaje-de-error';
import {
  ConversacionesRepository,
  type Canal,
} from '../conversaciones.repository';

/** A quién le quedan las empresas y las cotizaciones grandes (doc 28 §75). */
@Injectable()
export class EncargadoDeEmpresas {
  constructor(
    private readonly chats: ConversacionesRepository,
    private readonly permisos: PermisosService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(EncargadoDeEmpresas.name);
  }

  /** Lo deja a su cargo si no lo tenía nadie. Si esa persona ya no ve el
   *  canal o algo falla, el chat igual espera al equipo, sin asignar. */
  async asignar(empresa: number, canal: Canal, chatId: number): Promise<void> {
    if (!canal.empresas_a) return;
    try {
      const quien = (
        await this.permisos.quienesVenElCanal(empresa, canal)
      ).find((p) => p.id === canal.empresas_a);
      if (quien)
        await this.chats.tomarSiEstaLibre(chatId, empresa, {
          id: quien.id,
          nombre: quien.nombre,
        });
    } catch (error) {
      this.logger.warn(`chat ${chatId} sin asignar: ${mensajeDe(error)}`);
    }
  }
}
