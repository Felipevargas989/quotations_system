import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import type { User } from 'src/users/entities/user.entity';
import { CierraSolaService } from '../cierre/cierra-sola.service';
import {
  ConversacionesRepository,
  type Canal,
} from '../conversaciones.repository';
import { LateCheckoutService } from '../reservas/late-checkout.service';
import { PagoDeLaReservaService } from '../reservas/pago-de-la-reserva.service';
import { AtiendeSolaService } from './atiende-sola.service';

/** `silencio`: el cliente no contesta (§51). */
export type QueSimula = 'pagar' | 'pagar_late' | 'vencer' | 'silencio';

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
    private readonly cierra: CierraSolaService,
    private readonly lates: LateCheckoutService,
  ) {}

  async nuevo(user: User) {
    const canal = (await this.suCanal(user)) ?? (await this.crearCanal(user));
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

  private async suCanal(user: User) {
    return (await this.chats.canales(user.company_id)).find(
      (c) => c.tipo === 'prueba' && c.activo && this.loVe(user, c),
    );
  }

  private loVe(user: User, canal: Pick<Canal, 'solo_para'>) {
    return !canal.solo_para || canal.solo_para.includes(user.id);
  }

  /** La primera vez se hace solo, a la vista de quien ensaya y nadie más. */
  private async crearCanal(user: User) {
    await this.chats.guardarCanal({
      company_id: user.company_id,
      tipo: 'prueba',
      nombre: 'Ensayos con Bela',
      id_externo: `ensayo-${String(user.company_id)}`,
      pagina_id: null,
      llave_cifrada: null,
      conectado_por_nombre: user.full_name,
      solo_para: [user.id],
    });
    const nuevo = await this.suCanal(user);
    if (!nuevo) throw new BadRequestException('No se pudo abrir el ensayo.');
    // En un ensayo la reserva es simulada: la hace sola.
    await this.chats.cambiarCanal(nuevo.id, user.company_id, {
      reserva_sola: true,
    });
    return nuevo;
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

  async simular(user: User, id: number, que: QueSimula) {
    await this.exigir(user, id);
    if (que === 'silencio') {
      const hizo = await this.cierra.simular(user.company_id, id);
      if (!hizo)
        throw new BadRequestException(
          'Este chat no se cierra solo: espera a una persona, está pospuesto o tiene algo pendiente.',
        );
      return { ok: true, hizo };
    }
    if (que === 'pagar_late') {
      await this.lates.simularPago(user.company_id, id);
      return { ok: true };
    }
    await this.pagos.simular(user.company_id, id, que);
    return { ok: true };
  }

  private async exigir(user: User, id: number) {
    const chat = await this.chats.una(id, user.company_id);
    const canal = (await this.chats.canales(user.company_id)).find(
      (c) => c.id === chat?.canal_id,
    );
    if (!chat || canal?.tipo !== 'prueba' || !this.loVe(user, canal))
      throw new NotFoundException('Ese ensayo no existe.');
    return { chat, canal };
  }
}
