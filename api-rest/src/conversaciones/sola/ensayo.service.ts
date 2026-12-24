import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import type { User } from 'src/users/entities/user.entity';
import { ConversacionesRepository } from '../conversaciones.repository';
import { PagoDeLaReservaService } from '../reservas/pago-de-la-reserva.service';
import { AtiendeSolaService } from './atiende-sola.service';

/**
 * ENSAYAR CON BELIA (doc 28 §26): el administrador escribe como si fuera el
 * cliente y ella atiende sola. Solo en un canal de prueba: nada sale afuera.
 */
@Injectable()
export class EnsayoService {
  constructor(
    private readonly chats: ConversacionesRepository,
    private readonly sola: AtiendeSolaService,
    private readonly pagos: PagoDeLaReservaService,
  ) {}

  async nuevo(user: User) {
    const canal = (await this.chats.canales(user.company_id)).find(
      (c) => c.tipo === 'prueba' && c.activo,
    );
    if (!canal)
      throw new BadRequestException('Aquí no hay un canal de prueba.');
    const cuando = new Date().toLocaleString('es-CL', {
      timeZone: 'America/Santiago',
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    return this.chats.abrirEnsayo(
      canal,
      `ensayo-${randomUUID()}`,
      `Ensayo ${cuando}`,
    );
  }

  async escribir(user: User, id: number, escrito: string) {
    const texto = escrito.trim();
    if (!texto) throw new BadRequestException('Escribe un mensaje.');
    const { chat, canal } = await this.exigir(user, id);
    await this.chats.recibir(canal, {
      contacto: chat.contacto_id_externo,
      id: `ensayo-${randomUUID()}`,
      sentido: 'entra',
      texto,
      adjuntos: [],
      enviadoEn: new Date().toISOString(),
    });
    void this.sola.alLlegar(user.company_id, id);
    return { ok: true };
  }

  async simular(user: User, id: number, que: 'pagar' | 'vencer') {
    await this.exigir(user, id);
    await this.pagos.simular(user.company_id, id, que);
    return { ok: true };
  }

  private async exigir(user: User, id: number) {
    const chat = await this.chats.una(id, user.company_id);
    const canal = (await this.chats.canales(user.company_id)).find(
      (c) => c.id === chat?.canal_id,
    );
    if (!chat || canal?.tipo !== 'prueba')
      throw new NotFoundException('Ese ensayo no existe.');
    return { chat, canal };
  }
}
