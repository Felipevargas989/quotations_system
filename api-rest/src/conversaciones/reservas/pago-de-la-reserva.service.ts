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
import { AlohaService } from 'src/aloha/aloha.service';
import { ConectorDeAlohaService } from 'src/aloha/conector/conector.service';
import {
  RechazoDeAloha,
  type Lectura,
  type Llamar,
} from 'src/aloha/conector/mcp';
import { LinksDePagoClient } from 'src/aloha/links-de-pago.client';
import { mensajeDe } from 'src/logging/mensaje-de-error';
import { hoyEnChile } from 'src/oportunidades/analisis/comun';
import { ConversacionesRepository } from '../conversaciones.repository';
import { esSimulada, linkCreado, linksDe, unaNoche } from './links';
import { reservaParaBelia, type ReservaParaBelia } from './para-belia';
import {
  ReservasDelChatRepository,
  type Quien,
  type ReservaDelChat,
  type ReservaEnAloha,
} from './reservas.repository';

const EVENTIA = { id: null, nombre: 'Eventia' };
export const PLAZO_CUMPLIDO =
  'Se cumplió el plazo sin pago. Si no mandó un comprobante, libera la cabaña.';
/** Cancelar la reserva no anula su link (medido el 22-12-2026). */
type FinDelLink = 'sin_link' | 'anulado' | 'vivo' | 'con_plata';
const DEL_LINK: Record<FinDelLink, string> = {
  sin_link: '',
  anulado: ' Su link de pago quedó anulado.',
  vivo: ' Su link de pago sigue vivo: anúlalo en Aloha.',
  con_plata: ' Su link de pago tiene un pago hecho o en camino.',
};
const pesos = (n: number) => `$${n.toLocaleString('es-CL')}`;

export type NovedadDelPago = 'pagada' | 'vencida';

/** La pantalla pide el chat a cada rato: a Aloha, una vez por minuto. */
const MIRADA_MS = 60_000;

/** Un link pagado o con la plata en camino: esa cabaña no se suelta. */
const CON_PLATA = ['completed', 'in_transit', 'processing'];

/**
 * EL PAGO DE LA RESERVA DEL CHAT (doc 28 §23). El link lo aprueba una persona,
 * porque Aloha lo pide para cada cambio. Que se pagó lo dice Aloha, nunca el
 * cliente. Sin pago al cumplirse el plazo, avisa; soltar la cabaña también lo
 * aprueba una persona.
 */
@Injectable()
export class PagoDeLaReservaService {
  /** Quien atiende el chat se entera (doc 28 §26). Dice si se hizo cargo. */
  alCambiar?: (
    empresa: number,
    chatId: number,
    r: ReservaDelChat,
    que: NovedadDelPago,
  ) => Promise<boolean>;

  private revisando = false;
  private readonly miradas = new Map<number, number>();
  /** Las que se están mirando: dos a la vez anotarían dos veces. */
  private readonly mirando = new Map<number, Promise<boolean>>();

  constructor(
    private readonly repo: ReservasDelChatRepository,
    private readonly chats: ConversacionesRepository,
    private readonly conector: ConectorDeAlohaService,
    private readonly aloha: AlohaClient,
    private readonly pagos: LinksDePagoClient,
    private readonly config: ConfigService,
    private readonly logger: PinoLogger,
    avisos: AlohaService,
  ) {
    this.logger.setContext(PagoDeLaReservaService.name);
    avisos.alMoverse = (empresa, reserva) => this.alAvisar(empresa, reserva);
  }

  /** Crea el link por una noche. Si ya hay uno vigente, usa ese. */
  async crearLink(
    user: Quien,
    chatId: number,
    id: number,
    simulado = false,
  ): Promise<void> {
    if (simulado) return this.simularLink(user.company_id, chatId, id);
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
    } catch (error) {
      this.logger.warn(`sin link para la reserva ${id}: ${mensajeDe(error)}`);
      await this.repo.soltarLink(user.company_id, id);
      throw new BadGatewayException(
        'Aloha no entregó el link. Intenta de nuevo: si alcanzó a crearse, se usa ese mismo.',
      );
    }
  }

  /** El link de un ensayo: una dirección que no existe en internet. */
  private async simularLink(empresa: number, chatId: number, id: number) {
    const r = await this.repo.pedirLink(empresa, chatId, id);
    if (!r || !esSimulada(r))
      throw new ConflictException('Esa reserva ya tiene link o cambió.');
    await this.repo.guardarLink(empresa, id, {
      link_pago: `https://pago-simulado.invalid/${String(id)}`,
      link_monto: unaNoche(r),
    });
  }

  /** En un ensayo, hace como que pagó o como que se cumplió el plazo. */
  async simular(empresa: number, chatId: number, que: 'pagar' | 'vencer') {
    const r = await this.repo.delChat(empresa, chatId);
    if (!r || r.estado !== 'reservada' || !esSimulada(r))
      throw new ConflictException('No hay una reserva simulada por pagar.');
    if (que === 'vencer') {
      if (!(await this.alCambiar?.(empresa, chatId, r, 'vencida')))
        await this.liberar(
          { ...EVENTIA, company_id: empresa, full_name: EVENTIA.nombre },
          chatId,
          r.id,
        );
      return;
    }
    const pagada = await this.repo.pasar(empresa, chatId, r.id, 'reservada', {
      estado: 'confirmada',
      pagado: Number(r.link_monto ?? unaNoche(r)),
    });
    if (!pagada) throw new ConflictException('Esa reserva ya cambió.');
    await this.nota(
      empresa,
      chatId,
      `Ensayo: pago simulado de ${pesos(Number(pagada.pagado))}.`,
      EVENTIA,
    );
    await this.alCambiar?.(empresa, chatId, pagada, 'pagada');
  }

  private async links(llamar: Llamar<Lectura>, reserva: string) {
    return linksDe(
      await llamar('get_payment_links', { booking_ids: [reserva] }),
      reserva,
    );
  }

  /** Anula los links. Uno que no se pudo queda vivo y la nota lo dice. */
  private async anular(urls: (string | null)[]): Promise<FinDelLink> {
    let fin: FinDelLink = 'sin_link';
    for (const url of new Set(urls)) {
      if (!url) continue;
      try {
        const estado = await this.pagos.anular(url);
        if (CON_PLATA.includes(estado)) return 'con_plata';
        if (estado === 'active') fin = 'vivo';
        else if (fin === 'sin_link') fin = 'anulado';
      } catch (error) {
        this.logger.warn(`un link quedó sin anular: ${mensajeDe(error)}`);
        fin = 'vivo';
      }
    }
    return fin;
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
    await this.mirarAhora(empresa, chatId);
  }

  /** Aloha avisó que se movió una reserva: se mira al tiro, sin esperar el
   *  reloj, que queda de respaldo (§48). Nunca lanza. */
  async alAvisar(empresa: number, reserva: string): Promise<void> {
    try {
      const chatId = await this.repo.chatDe(empresa, reserva);
      if (!chatId) return;
      // Una mirada en curso pudo leer Aloha antes del pago.
      await this.mirando.get(chatId);
      await this.mirarAhora(empresa, chatId);
    } catch (error) {
      this.logger.warn(
        `sin mirar la reserva avisada ${reserva}: ${mensajeDe(error)}`,
      );
    }
  }

  /** Dice si Aloha contestó. Nunca lanza. */
  private mirarAhora(empresa: number, chatId: number): Promise<boolean> {
    const enCurso = this.mirando.get(chatId);
    if (enCurso) return enCurso;
    this.miradas.set(chatId, Date.now());
    const nueva = (async () => {
      try {
        for (const r of await this.repo.enAloha(empresa, chatId))
          await this.ponerAlDia(empresa, r);
        return true;
      } catch (error) {
        this.logger.warn(
          `sin mirar el pago del chat ${chatId}: ${mensajeDe(error)}`,
        );
        return false;
      }
    })().finally(() => this.mirando.delete(chatId));
    this.mirando.set(chatId, nueva);
    return nueva;
  }

  /** En qué va la reserva de este chat, recién mirado en Aloha, para que BelIA
   *  conteste (doc 28 §24). */
  async paraBelia(
    empresa: number,
    chatId: number,
  ): Promise<ReservaParaBelia | null> {
    let r = await this.repo.delChat(empresa, chatId);
    if (!r) return null;
    if (esSimulada(r)) return reservaParaBelia(r, true, hoyEnChile());
    let segura = this.aloha.conectado && this.conector.usaAloha(empresa);
    if (segura && ['reservada', 'liberada'].includes(r.estado)) {
      segura = await this.mirarAhora(empresa, chatId);
      r = (await this.repo.delChat(empresa, chatId)) ?? r;
    }
    // Una confirmada ya no la mira el reloj: pudo cancelarse después.
    if (segura && r.estado === 'confirmada' && r.aloha_reserva_id)
      try {
        const viva = await this.aloha.reserva(r.aloha_reserva_id);
        segura = viva.status !== 'cancelled' && viva.status !== 'pending';
        r = { ...r, pagado: Math.round(Number(viva.paid_amount ?? 0)) || 0 };
      } catch (error) {
        this.logger.warn(`sin leer la reserva ${r.id}: ${mensajeDe(error)}`);
        segura = false;
      }
    return reservaParaBelia(r, segura, hoyEnChile());
  }

  /** La reserva como está guardada, sin preguntarle a Aloha. */
  guardada(empresa: number, chatId: number) {
    return this.repo.delChat(empresa, chatId);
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
      return paso;
    };

    if (enAloha.status === 'cancelled') {
      if (pagado > 0)
        return quedar(
          'por_revisar',
          `Ojo: la reserva está cancelada en Aloha y tiene ${pesos(pagado)} pagados.`,
        );
      if (r.estado !== 'reservada') return;
      const fin: FinDelLink = !r.link_pago
        ? 'sin_link'
        : this.conector.puedeReservar
          ? await this.anular([r.link_pago])
          : 'vivo';
      return quedar(
        fin === 'con_plata' ? 'por_revisar' : 'liberada',
        `La reserva se canceló en Aloha.${DEL_LINK[fin]}`,
      );
    }
    if (r.estado === 'liberada') return;
    if (pagado > 0) {
      const pagada = await quedar(
        'confirmada',
        `Aloha registró el pago: ${pesos(pagado)} de ${pesos(Number(r.total))}.`,
      );
      if (pagada)
        await this.alCambiar?.(empresa, r.conversacion_id, pagada, 'pagada');
      return;
    }
    if (enAloha.status !== 'pending')
      return quedar(
        'confirmada',
        'La reserva se confirmó en Aloha, sin pago registrado.',
      );
    await this.avisarPlazo(empresa, r);
  }

  /** Se cumplió el plazo sin pago: el chat vuelve a la bandeja, una vez. Suelta
   *  una persona, o BelIA si atiende sola (§26): la llave de sistema no cancela lo que no creó (404) y la otra
   *  vía exige que alguien confirme. */
  private async avisarPlazo(empresa: number, r: ReservaEnAloha) {
    if (!r.vence_en || Date.parse(r.vence_en) > Date.now()) return;
    const chat = r.conversacion_id;
    const notas = await this.chats.notas(chat, empresa);
    if (notas.some((n) => n.texto === PLAZO_CUMPLIDO)) return;
    if (await this.alCambiar?.(empresa, chat, r, 'vencida')) return;
    await this.chats.anotar(chat, empresa, PLAZO_CUMPLIDO, EVENTIA);
    await this.chats.cambiar(chat, empresa, {
      estado: 'persona',
      vuelve_a: null,
      espera_equipo_en: new Date().toISOString(),
      pospuesta_hasta: null,
      sin_leer: 1,
    });
  }

  /** Cancela en Aloha una reserva sin pago. */
  async liberar(user: Quien, chatId: number, id: number): Promise<void> {
    const deEnsayo = await this.repo.delChat(user.company_id, chatId);
    if (
      deEnsayo?.id === id &&
      deEnsayo.estado === 'reservada' &&
      esSimulada(deEnsayo)
    ) {
      await this.repo.pasar(user.company_id, chatId, id, 'reservada', {
        estado: 'liberada',
        pagado: 0,
        resuelta_por: user.id,
        resuelta_por_nombre: user.full_name,
      });
      return;
    }
    if (!this.conector.puedeReservar)
      throw new BadRequestException(
        'Liberar cabañas desde el chat todavía está apagado.',
      );
    const empresa = user.company_id;
    const r = (await this.repo.enAloha(empresa, chatId)).find(
      (x) => x.id === id && x.estado === 'reservada',
    );
    if (!r) throw new ConflictException('Esa reserva ya cambió.');
    const reserva = r.aloha_reserva_id;
    // La cambia el pedido de más abajo.
    let fin = (r.link_pago ? 'vivo' : 'sin_link') as FinDelLink;
    try {
      const antes = await this.aloha.reserva(reserva);
      const conPlata = await this.conector.paraReservar(
        empresa,
        async (llamar) => {
          const links = await this.links(llamar, reserva);
          if (
            Number(antes.paid_amount ?? 0) > 0 ||
            links.some((l) => CON_PLATA.includes(l.estado))
          )
            return true;
          if (!['pending', 'cancelled'].includes(antes.status ?? ''))
            return false;
          // Primero el link: si justo lo pagaron, la cabaña no se suelta.
          fin = await this.anular([
            r.link_pago,
            ...links.filter((l) => l.estado === 'active').map((l) => l.url),
          ]);
          if (fin === 'con_plata') return true;
          if (antes.status === 'cancelled') return false;
          const vista = (await llamar('prepare_change_booking_status', {
            booking_id: reserva,
            status: 'cancelled',
          })) as { confirmation_id?: unknown };
          await llamar('confirm_action', {
            confirmation_id: vista.confirmation_id,
          });
          return false;
        },
      );
      if (conPlata)
        throw new ConflictException(
          'Tiene un pago hecho o en camino: no se liberó.',
        );
    } catch (error) {
      if (error instanceof ConflictException) throw error;
      // Puede haberse cancelado igual: lo dice la lectura que sigue.
      this.logger.warn(`al liberar la reserva ${id}: ${mensajeDe(error)}`);
    }
    const ahora = await this.aloha.reserva(reserva).catch(() => null);
    if (ahora?.status !== 'cancelled')
      throw new BadGatewayException(
        `Aloha no la canceló.${fin === 'anulado' ? DEL_LINK.anulado : ''} Mírala en Aloha o intenta de nuevo.`,
      );
    await this.repo.pasar(empresa, chatId, id, 'reservada', {
      estado: 'liberada',
      pagado: 0,
      resuelta_por: user.id,
      resuelta_por_nombre: user.full_name,
    });
    await this.nota(
      empresa,
      chatId,
      `Liberada en Aloha: ${r.cabana}.${DEL_LINK[fin]}`,
      {
        id: user.id,
        nombre: user.full_name,
      },
    );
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
