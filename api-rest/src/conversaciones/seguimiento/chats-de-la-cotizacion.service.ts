import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PermisosService } from 'src/auth/permisos.service';
import { AlcanceDeRecepcion } from 'src/clients/alcance-de-recepcion';
import { correosDeLaCotizacion } from 'src/quotations/seguimiento/ultimo-correo';
import type { User } from 'src/users/entities/user.entity';
import {
  ConversacionesRepository,
  type Canal,
} from '../conversaciones.repository';
import type { TipoDeCanal } from '../meta/entrada';
import { correoDeVerdad } from '../simulado';
import {
  ChatsDeLaCotizacionRepository,
  type ChatEncontrado,
} from './chats-de-la-cotizacion.repository';
import { aQuienEscribirle } from './reglas';
import { SeguimientoPorWhatsappRepository } from './seguimiento.repository';

export interface ChatDeLaCotizacion {
  id: number;
  canal: TipoDeCanal;
  nombre: string | null;
  asunto: string | null;
  ultimo_mensaje: string | null;
  ultimo_mensaje_en: string | null;
  ultimo_sentido: 'entra' | 'sale' | null;
}

const LETRAS_PARA_BUSCAR = 3;

/**
 * SUS CHATS, DENTRO DE LA COTIZACIÓN (doc 28 §98; Felipe, 29-12-2026). Nadie
 * los sube: se reconocen por el cliente, su teléfono o su correo. Cada persona
 * ve solo los de los canales que ya ve en Comunicaciones (§14).
 */
@Injectable()
export class ChatsDeLaCotizacionService {
  constructor(
    private readonly repo: ChatsDeLaCotizacionRepository,
    private readonly cotizaciones: SeguimientoPorWhatsappRepository,
    private readonly conversaciones: ConversacionesRepository,
    private readonly permisos: PermisosService,
    private readonly alcance: AlcanceDeRecepcion,
  ) {}

  /** La cotización y los canales que ve esta persona. En producción, los
   *  ensayos de Bela no son de un cliente. */
  private async leer(user: User, id: string) {
    await this.alcance.exigirElTipo(user, id);
    const [q, todos] = await Promise.all([
      this.cotizaciones.cotizacion(id, user.company_id),
      this.conversaciones.canales(user.company_id),
    ]);
    if (!q) throw new NotFoundException('Cotización no encontrada.');
    const ve = await this.permisos.canalesQueVe(user, todos);
    return {
      q,
      canales: new Map(
        ve
          .filter((c) => c.tipo !== 'prueba' || !correoDeVerdad())
          .map((c) => [c.id, c]),
      ),
    };
  }

  private mostrar(
    lista: ChatEncontrado[],
    canales: Map<number, Canal>,
  ): ChatDeLaCotizacion[] {
    return lista
      .flatMap((c) => {
        const canal = canales.get(c.canal_id);
        return canal
          ? [
              {
                id: c.id,
                canal: canal.tipo,
                nombre: c.contacto_nombre,
                asunto: c.asunto,
                ultimo_mensaje: c.ultimo_mensaje,
                ultimo_mensaje_en: c.ultimo_mensaje_en,
                ultimo_sentido: c.ultimo_sentido,
              },
            ]
          : [];
      })
      .sort((a, b) =>
        (b.ultimo_mensaje_en ?? '').localeCompare(a.ultimo_mensaje_en ?? ''),
      );
  }

  async lista(user: User, id: string) {
    const { q, canales } = await this.leer(user, id);
    const [chats, cuantas] = await Promise.all([
      this.repo.suyos(user.company_id, [...canales.keys()], {
        cotizacion: q.id,
        cliente: q.client_id,
        telefono: aQuienEscribirle(q).telefono,
        correos: correosDeLaCotizacion(q),
      }),
      q.client_id
        ? this.repo.cuantasCotizaciones(user.company_id, q.client_id)
        : 1,
    ]);
    return {
      chats: this.mostrar(chats, canales),
      /** Cuántas tiene el cliente: sus chats salen en todas. */
      cotizaciones_del_cliente: cuantas,
      se_puede_vincular: !!q.client_id,
    };
  }

  /** Los que calzan, con el cliente que ya tienen: esos no se cambian aquí. */
  async buscar(user: User, id: string, texto: string) {
    const { q, canales } = await this.leer(user, id);
    const buscado = texto.trim();
    if (buscado.length < LETRAS_PARA_BUSCAR) return [];
    const hallados = await this.repo.buscar(
      user.company_id,
      [...canales.keys()],
      buscado,
    );
    const deQuien = new Map(
      hallados.map((c) => [
        c.id,
        c.client_id && c.client_id !== q.client_id
          ? (c.cliente?.name ?? 'otro cliente')
          : null,
      ]),
    );
    return this.mostrar(
      hallados.filter((c) => !c.client_id || c.client_id !== q.client_id),
      canales,
    ).map((c) => ({ ...c, es_de: deQuien.get(c.id) ?? null }));
  }

  async vincular(user: User, id: string, chat: number) {
    const { q, canales } = await this.leer(user, id);
    if (!q.client_id)
      throw new ConflictException('Esta cotización todavía no tiene cliente.');
    const c = await this.conversaciones.una(chat, user.company_id);
    if (!c || !canales.has(c.canal_id))
      throw new NotFoundException('Esa conversación no existe.');
    if (c.client_id === q.client_id) return { ok: true };
    if (
      c.client_id ||
      !(await this.repo.vincular(user.company_id, chat, q.client_id))
    )
      throw new ConflictException(
        'Ese chat ya es de otro cliente. Se cambia en Comunicaciones.',
      );
    return { ok: true };
  }
}
