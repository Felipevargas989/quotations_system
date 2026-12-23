import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PinoLogger } from 'nestjs-pino';
import { AlohaClient } from 'src/aloha/aloha.client';
import { ConectorDeAlohaService } from 'src/aloha/conector/conector.service';
import {
  RechazoDeAloha,
  type Lectura,
  type Llamar,
} from 'src/aloha/conector/mcp';
import { mensajeDe } from 'src/logging/mensaje-de-error';
import { hoyEnChile } from 'src/oportunidades/analisis/comun';
import type { User } from 'src/users/entities/user.entity';
import { ConversacionesRepository } from '../conversaciones.repository';
import { linkCreado, linksDe, unaNoche } from './links';
import {
  ReservasDelChatRepository,
  type ReservaEnAloha,
} from './reservas.repository';

const EVENTIA = { id: null, nombre: 'Eventia' };
const pesos = (n: number) => `$${n.toLocaleString('es-CL')}`;

/** La pantalla pide el chat a cada rato: a Aloha, una vez por minuto. */
const MIRADA_MS = 60_000;

/** Un link pagado o con la plata en camino: esa cabaña no se suelta. */
const CON_PLATA = ['completed', 'in_transit'];

/**
 * EL PAGO DE LA RESERVA DEL CHAT (doc 28 §23). El link lo aprueba una persona,
 * porque Aloha lo pide para cada cambio. Que se pagó lo dice Aloha, nunca el
 * cliente. Sin pago al cumplirse el plazo, la cabaña se suelta sola; ante
 * cualquier duda, no.
 */
@Injectable()
export class PagoDeLaReservaService {
  private revisando = false;
  private readonly miradas = new Map<number, number>();

  constructor(
    private readonly repo: ReservasDelChatRepository,
    private readonly chats: ConversacionesRepository,
    private readonly conector: ConectorDeAlohaService,
    private readonly aloha: AlohaClient,
    private readonly config: ConfigService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(PagoDeLaReservaService.name);
  }

  /** Crea el link por una noche. Si ya hay uno vigente, usa ese. */
  async crearLink(user: User, chatId: number, id: number): Promise<void> {
    if (!this.conector.puedeReservar)
      throw new BadRequestException(
        'Cobrar en Aloha desde el chat todavía está apagado.',
      );
    const r = await this.repo.pedirLink(user.company_id, chatId, id);
    if (!r?.aloha_reserva_id)
      throw new ConflictException('Esa reserva ya tiene link o cambió.');
    const reserva = r.aloha_reserva_id;
    const monto = unaNoche(r);

    try {
      const link = await this.conector.paraReservar(
        user.company_id,
        async (llamar) => {
          const vigente = async () =>
            (await this.links(llamar, reserva)).find(
              (l) => l.estado === 'active' && l.url,
            );
          const ya = await vigente();
          if (ya) return ya;
          const vista = (await llamar('prepare_create_payment_link', {
            booking_id: reserva,
            kind: 'local',
            amount: String(monto),
            currency: 'CLP',
            payer_currency: 'CLP',
            // El cliente paga justo lo que se le dijo.
            amount_type: 'charge',
            customer_paid_fee: false,
          })) as { confirmation_id?: unknown };
          const creado = linkCreado(
            await llamar('confirm_action', {
              confirmation_id: vista.confirmation_id,
            }),
          );
          return creado ? { url: creado, monto } : await vigente();
        },
      );
      if (!link?.url) throw new RechazoDeAloha('no trajo el link');
      await this.repo.guardarLink(user.company_id, id, {
        link_pago: link.url,
        link_monto: link.monto ?? monto,
      });
      await this.nota(
        user.company_id,
        chatId,
        `Link de pago creado: ${pesos(link.monto ?? monto)}.`,
        { id: user.id, nombre: user.full_name },
      );
    } catch (error) {
      this.logger.warn(`sin link para la reserva ${id}: ${mensajeDe(error)}`);
      await this.repo.soltarLink(user.company_id, id);
      throw new BadGatewayException(
        'Aloha no entregó el link. Intenta de nuevo: si alcanzó a crearse, se usa ese mismo.',
      );
    }
  }

  private async links(llamar: Llamar<Lectura>, reserva: string) {
    return linksDe(
      await llamar('get_payment_links', { booking_ids: [reserva] }),
      reserva,
    );
  }

  /** Mira en Aloha las que esperan pago. Una que falla no frena al resto. */
  @Cron(CronExpression.EVERY_5_MINUTES)
  async revisar(): Promise<void> {
    const empresa = Number(this.config.get<string>('ALOHA_EMPRESA') ?? '');
    if (!empresa || !this.aloha.conectado || this.revisando) return;
    this.revisando = true;
    try {
      for (const r of await this.repo.enAloha(empresa)) {
        try {
          await this.ponerAlDia(empresa, r);
        } catch (error) {
          this.logger.warn(
            `sin revisar el pago de la reserva ${r.id}: ${mensajeDe(error)}`,
          );
        }
      }
    } catch (error) {
      this.logger.error(`el reloj de las reservas: ${mensajeDe(error)}`);
    } finally {
      this.revisando = false;
    }
  }

  /** Al abrir el chat, sin esperar el reloj. Nunca lanza. */
  async mirar(empresa: number, chatId: number): Promise<void> {
    const ahora = Date.now();
    if (
      !this.aloha.conectado ||
      !this.conector.usaAloha(empresa) ||
      (this.miradas.get(chatId) ?? 0) > ahora - MIRADA_MS
    )
      return;
    this.miradas.set(chatId, ahora);
    try {
      for (const r of await this.repo.enAloha(empresa, chatId))
        await this.ponerAlDia(empresa, r);
    } catch (error) {
      this.logger.warn(
        `sin mirar el pago del chat ${chatId}: ${mensajeDe(error)}`,
      );
    }
  }

  private async ponerAlDia(empresa: number, r: ReservaEnAloha) {
    const enAloha = await this.aloha.reserva(r.aloha_reserva_id);
    const pagado = Math.round(Number(enAloha.paid_amount ?? 0)) || 0;
    const quedar = async (
      estado: 'confirmada' | 'liberada' | 'por_revisar',
      nota: string,
    ) => {
      const paso = await this.repo.pasar(
        empresa,
        r.conversacion_id,
        r.id,
        r.estado,
        { estado, pagado },
      );
      if (paso) await this.nota(empresa, r.conversacion_id, nota, EVENTIA);
    };

    if (enAloha.status === 'cancelled') {
      if (pagado > 0)
        return quedar(
          'por_revisar',
          `Ojo: la reserva está cancelada en Aloha y tiene ${pesos(pagado)} pagados.`,
        );
      if (r.estado === 'reservada')
        await quedar('liberada', 'La reserva se canceló en Aloha.');
      return;
    }
    if (r.estado === 'liberada') return;
    if (pagado > 0)
      return quedar(
        'confirmada',
        `Aloha registró el pago: ${pesos(pagado)} de ${pesos(Number(r.total))}.`,
      );
    if (enAloha.status !== 'pending')
      return quedar(
        'confirmada',
        'La reserva se confirmó en Aloha, sin pago registrado.',
      );
    if (await this.seSuelta(empresa, r)) {
      const c = await this.aloha.cancelarReserva(r.aloha_reserva_id);
      if (c.status !== 'cancelled')
        throw new Error(`Aloha la dejó en ${c.status ?? 'nada'}`);
      await quedar(
        'liberada',
        `Pasaron las 48 horas sin pago: ${r.cabana} quedó libre en Aloha.`,
      );
    }
  }

  /** Solo sin ninguna señal de pago. */
  private async seSuelta(empresa: number, r: ReservaEnAloha) {
    if (!this.conector.puedeReservar) return false;
    if (!r.vence_en || Date.parse(r.vence_en) > Date.now()) return false;
    // El día de la llegada ya lo ve recepción.
    if (r.llegada <= hoyEnChile()) return false;
    // Un archivo después de reservar puede ser el comprobante.
    const mensajes = await this.chats.mensajes(r.conversacion_id, empresa);
    const desde = Date.parse(r.resuelta_en ?? '') || 0;
    if (
      mensajes.some(
        (m) =>
          m.sentido === 'entra' &&
          m.adjuntos.length > 0 &&
          Date.parse(m.enviado_en) > desde,
      )
    )
      return false;
    // Sin poder leer los links no se sabe: no se suelta.
    const links = await this.conector.conAloha(empresa, (llamar) =>
      this.links(llamar, r.aloha_reserva_id),
    );
    return !!links && !links.some((l) => CON_PLATA.includes(l.estado));
  }

  private async nota(
    empresa: number,
    chatId: number,
    texto: string,
    autor: { id: string | null; nombre: string },
  ) {
    await this.chats
      .anotar(chatId, empresa, texto, autor)
      .catch((error: unknown) =>
        this.logger.warn(`sin la nota del chat ${chatId}: ${mensajeDe(error)}`),
      );
  }
}
