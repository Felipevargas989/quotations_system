import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PinoLogger } from 'nestjs-pino';
import { AlohaService } from 'src/aloha/aloha.service';
import { ConectorDeAlohaService } from 'src/aloha/conector/conector.service';
import {
  RechazoDeAloha,
  TOPE_POR_LECTURA,
  type Escritura,
  type Lectura,
  type Llamar,
} from 'src/aloha/conector/mcp';
import { LinksDePagoClient } from 'src/aloha/links-de-pago.client';
import { mensajeDe } from 'src/logging/mensaje-de-error';
import { hoyEnChile } from 'src/oportunidades/analisis/comun';
import type { User } from 'src/users/entities/user.entity';
import {
  ConversacionesRepository,
  type Canal,
  type Conversacion,
  type Mensaje,
} from '../conversaciones.repository';
import { SalidaDelChat } from '../salida.service';
import { yaVioElTotal } from './datos-del-cliente';
import {
  alDia,
  avisoDeLink,
  avisoDeRechazo,
  CARGO,
  HASTA,
  nocheConDesayuno,
  soloDesayuno,
} from './late-checkout';
import {
  LateCheckoutRepository,
  type LateCheckout,
  type LatePorPagar,
} from './late-checkout.repository';
import { esSimulada, linkCreado, linksDe, unaNoche } from './links';
import { PagoDeLaReservaService } from './pago-de-la-reserva.service';
import type { ReservaDelChat } from './reservas.repository';

const EVENTIA = { id: null, nombre: 'Eventia' };
const CAMBIO = 'Ese late check-out ya cambió.';
const CON_PLATA = ['completed', 'in_transit', 'processing'];
const pesos = (n: number) => `$${n.toLocaleString('es-CL')}`;

export interface PedidoDeLate {
  reserva_id: number;
  monto: number;
}

/**
 * EL LATE CHECK-OUT POR LINK (doc 28 §79). Bela da el valor y deja el pedido;
 * Recepción confirma que se puede, y recién ahí se suma el cargo a la reserva
 * en Aloha y sale el link. Que se pagó lo dice Aloha. Solo para reservas
 * hechas por el chat.
 */
@Injectable()
export class LateCheckoutService {
  /** Se lo cuenta al cliente (lo conecta `AtiendeSolaService`). */
  alPagar?: (
    empresa: number,
    chatId: number,
    r: { nombre: string; salida: string },
    late: LateCheckout,
  ) => Promise<unknown>;

  private revisando = false;

  constructor(
    private readonly repo: LateCheckoutRepository,
    private readonly pagos: PagoDeLaReservaService,
    private readonly chats: ConversacionesRepository,
    private readonly salida: SalidaDelChat,
    private readonly conector: ConectorDeAlohaService,
    private readonly links: LinksDePagoClient,
    private readonly config: ConfigService,
    private readonly logger: PinoLogger,
    avisos: AlohaService,
  ) {
    this.logger.setContext(LateCheckoutService.name);
    // El aviso de Aloha ya lo escucha el pago de la reserva: va después.
    const antes = avisos.alMoverse;
    avisos.alMoverse = async (empresa, reserva) => {
      await antes?.(empresa, reserva);
      await this.mirar(empresa, reserva);
    };
  }

  // ---- Lo que pide Bela ----

  /** Cuánto cuesta y, si el cliente lo quiere, el pedido. No guarda nada. */
  async ver(
    empresa: number,
    chatId: number,
    loQuiere: boolean,
    mensajes: Mensaje[],
  ): Promise<
    | { problema: string }
    | { valor: number; hasta: string; pedido?: PedidoDeLate }
  > {
    const r = await this.pagos.guardada(empresa, chatId);
    if (r?.estado !== 'confirmada' || r.salida < hoyEnChile())
      return {
        problema:
          'En este chat no hay una reserva confirmada. Dile que cuesta la mitad del valor de una noche y que recepción confirma si se puede ese día, y pasa el chat.',
      };
    if (r.late && r.late.estado !== 'anulado')
      return {
        problema:
          'Ya lo pidió: contéstale con late_checkout, en reserva_de_este_chat.',
      };
    const valor = await this.valor(empresa, r);
    if (!valor)
      return {
        problema:
          'El valor no se pudo ver: dile que se lo confirma el equipo, y pasa el chat.',
      };
    if (!loQuiere) return { valor, hasta: HASTA };
    if (!yaVioElTotal(valor, mensajes))
      return {
        problema: `Todavía no ha visto el valor: son ${pesos(valor)}, hasta las ${HASTA}. Dáselo y pregúntale si lo quiere.`,
      };
    return { valor, hasta: HASTA, pedido: { reserva_id: r.id, monto: valor } };
  }

  /** La mitad de su última noche, siempre a la tarifa con desayuno. */
  private async valor(
    empresa: number,
    r: ReservaDelChat,
  ): Promise<number | null> {
    let noche: number | null = null;
    if (soloDesayuno(r.tarifa)) noche = unaNoche(r);
    else
      try {
        const ultima = new Date(Date.parse(r.salida) - 86_400_000)
          .toISOString()
          .slice(0, 10);
        noche = nocheConDesayuno(
          await this.conector.conAloha(empresa, (llamar) =>
            llamar('get_pricing_calendar', {
              property_id: (
                this.config.get<string>('ALOHA_PROPIEDAD') ?? ''
              ).trim(),
              unit_ids: [r.unidad_id],
              from: ultima,
              to: ultima,
            }),
          ),
          r.unidad_id,
        );
      } catch (error) {
        this.logger.warn(`sin el valor de la noche: ${mensajeDe(error)}`);
      }
    return noche && Math.round(noche / 2);
  }

  guardar(empresa: number, chatId: number, pedido: PedidoDeLate) {
    return this.repo.guardar(empresa, chatId, pedido);
  }

  // ---- Lo que hace Recepción ----

  private async exigir(empresa: number, chatId: number, id: number) {
    const r = await this.pagos.guardada(empresa, chatId);
    if (!r?.late || r.late.id !== id) throw new ConflictException(CAMBIO);
    return { r, visto: r.late, late: alDia(r.late) };
  }

  /** Se puede: suma el cargo, crea el link y se lo manda. Repetirlo solo hace
   *  lo que faltó. */
  async aceptar(user: User, canal: Canal, chat: Conversacion, id: number) {
    const empresa = user.company_id;
    const { r, late } = await this.exigir(empresa, chat.id, id);
    let listo = late;
    if (late.estado === 'pedido')
      listo = await this.cobrar(user, chat, r, late);
    if (listo.estado !== 'por_pagar' || !listo.link_pago)
      throw new ConflictException(CAMBIO);
    const link = listo.link_pago;
    const yaSalio = (await this.chats.mensajes(chat.id, empresa)).some(
      (m) =>
        m.sentido === 'sale' && m.estado !== 'fallo' && m.texto?.includes(link),
    );
    if (!yaSalio) await this.decir(user, canal, chat, avisoDeLink(r, listo));
  }

  private async cobrar(
    user: User,
    chat: Conversacion,
    r: ReservaDelChat,
    late: LateCheckout,
  ): Promise<LateCheckout> {
    const empresa = user.company_id;
    const simulada = esSimulada(r);
    const reserva = r.aloha_reserva_id;
    if (!simulada && (!this.conector.puedeReservar || !reserva))
      throw new BadRequestException(
        'Cobrar en Aloha desde el chat todavía está apagado.',
      );
    const tomado = await this.repo.pasar(empresa, chat.id, late, {
      estado: 'cobrando',
      resuelto_por: user.id,
      resuelto_por_nombre: user.full_name,
    });
    if (!tomado) throw new ConflictException(CAMBIO);

    const paso = { cargado: !!late.cargo_en, sinRespuesta: false };
    let link: string | null = null;
    try {
      link = simulada
        ? `https://pago-simulado.invalid/late-${String(late.id)}`
        : await this.conector.paraReservar(empresa, (llamar) =>
            this.enAloha(llamar, empresa, reserva ?? '', r, late, paso),
          );
      if (!link) throw new RechazoDeAloha('no trajo el link');
    } catch (error) {
      this.logger.warn(
        `el late check-out ${String(late.id)}: ${mensajeDe(error)}`,
      );
      // Sin respuesta al confirmar el cargo, puede haber quedado sumado.
      const enDuda = paso.sinRespuesta && !(error instanceof RechazoDeAloha);
      await this.repo.pasar(empresa, chat.id, tomado, {
        estado: enDuda ? 'por_revisar' : 'pedido',
      });
      throw new BadGatewayException(
        enDuda
          ? 'Aloha no contestó. Mira en Aloha si el cargo quedó en la reserva.'
          : paso.cargado
            ? 'El cargo quedó en Aloha, pero falta el link. Intenta de nuevo.'
            : 'Aloha no aceptó el cargo. No se cobró nada.',
      );
    }
    const listo = await this.repo.pasar(empresa, chat.id, tomado, {
      estado: 'por_pagar',
      link_pago: link,
    });
    if (!listo) throw new ConflictException(CAMBIO);
    return alDia(listo);
  }

  private async enAloha(
    llamar: Llamar<Lectura | Escritura>,
    empresa: number,
    reserva: string,
    r: ReservaDelChat,
    late: LateCheckout,
    paso: { cargado: boolean; sinRespuesta: boolean },
  ): Promise<string | null> {
    paso.sinRespuesta = false;
    if (!paso.cargado) {
      const vista = (await llamar('prepare_add_charge', {
        booking_id: reserva,
        description: CARGO,
        amount: String(late.monto),
      })) as { confirmation_id?: unknown; preview?: { effects?: unknown } };
      // Si Aloha le sumara el IVA encima, no es lo que se le dijo al cliente.
      if (!/ya incluye/i.test(JSON.stringify(vista.preview?.effects ?? '')))
        throw new RechazoDeAloha('el cargo no trae el IVA incluido');
      paso.sinRespuesta = true;
      await llamar('confirm_action', {
        confirmation_id: vista.confirmation_id,
      });
      paso.cargado = true;
      paso.sinRespuesta = false;
      await this.repo.anotarCargo(empresa, late.id);
    }
    const vigente = async () =>
      linksDe(
        await llamar('get_payment_links', { booking_ids: [reserva] }),
        reserva,
      ).find(
        (l) =>
          l.estado === 'active' &&
          l.url !== r.link_pago &&
          l.monto === late.monto,
      )?.url ?? null;
    const ya = await vigente();
    if (ya) return ya;
    const vista = (await llamar('prepare_create_payment_link', {
      booking_id: reserva,
      kind: 'local',
      amount: String(late.monto),
      currency: 'CLP',
      payer_currency: 'CLP',
      amount_type: 'charge',
      customer_paid_fee: false,
      description: CARGO,
    })) as { confirmation_id?: unknown };
    return (
      linkCreado(
        await llamar('confirm_action', {
          confirmation_id: vista.confirmation_id,
        }),
      ) ?? (await vigente())
    );
  }

  /** Ese día no se puede: se le dice al cliente. */
  async rechazar(user: User, canal: Canal, chat: Conversacion, id: number) {
    const { r, late } = await this.exigir(user.company_id, chat.id, id);
    if (late.estado !== 'pedido' || late.cargo_en)
      throw new ConflictException(CAMBIO);
    // Si el mensaje no sale, el pedido vuelve a quedar a la vista.
    const tomado = await this.repo.pasar(user.company_id, chat.id, late, {
      estado: 'rechazado',
      resuelto_por: user.id,
      resuelto_por_nombre: user.full_name,
    });
    if (!tomado) throw new ConflictException(CAMBIO);
    try {
      await this.decir(user, canal, chat, avisoDeRechazo(r));
    } catch (error) {
      await this.repo.pasar(user.company_id, chat.id, tomado, {
        estado: 'pedido',
      });
      throw error;
    }
  }

  /** Ya no va: el link deja de servir. El conector no sabe quitar cargos, así
   *  que la nota lo pide. */
  async anular(user: User, chatId: number, id: number): Promise<void> {
    const empresa = user.company_id;
    const { r, visto, late } = await this.exigir(empresa, chatId, id);
    if (
      !['por_revisar', 'por_pagar'].includes(late.estado) &&
      !(late.estado === 'pedido' && late.cargo_en)
    )
      throw new ConflictException(CAMBIO);
    if (!esSimulada(r) && late.link_pago) {
      const fin = await this.links
        .anular(late.link_pago)
        .catch((e: unknown) => {
          this.logger.warn(`sin anular el link: ${mensajeDe(e)}`);
          return 'active';
        });
      if (CON_PLATA.includes(fin))
        throw new ConflictException(
          'Tiene un pago hecho o en camino: no se anuló.',
        );
      if (fin === 'active')
        throw new BadGatewayException(
          'Aloha no anuló el link. Intenta de nuevo.',
        );
    }
    if (
      !(await this.repo.pasar(empresa, chatId, visto, {
        estado: 'anulado',
        resuelto_por: user.id,
        resuelto_por_nombre: user.full_name,
      }))
    )
      throw new ConflictException(CAMBIO);
    if (!esSimulada(r))
      await this.nota(
        empresa,
        chatId,
        `Late check-out anulado. Si no lo pagó, quita en Aloha el cargo de ${pesos(late.monto)}.`,
        { id: user.id, nombre: user.full_name },
      );
  }

  private async decir(
    user: User,
    canal: Canal,
    chat: Conversacion,
    texto: string,
  ) {
    const motivo = await this.salida.salir(canal, chat, texto, user);
    if (motivo) throw new BadRequestException(`El mensaje no salió: ${motivo}`);
    await this.chats.tomarSiEstaLibre(chat.id, user.company_id, {
      id: user.id,
      nombre: user.full_name,
    });
  }

  // ---- El pago ----

  @Cron(CronExpression.EVERY_5_MINUTES)
  async revisar(): Promise<void> {
    const empresa = Number(this.config.get<string>('ALOHA_EMPRESA') ?? '');
    if (!empresa || this.revisando) return;
    this.revisando = true;
    try {
      await this.mirar(empresa);
    } finally {
      this.revisando = false;
    }
  }

  /** Mira en Aloha los links sin pagar. Nunca lanza. */
  private async mirar(empresa: number, reserva?: string): Promise<void> {
    try {
      const lista = await this.repo.porPagar(empresa, reserva);
      for (let i = 0; i < lista.length; i += TOPE_POR_LECTURA) {
        const van = lista.slice(i, i + TOPE_POR_LECTURA);
        const visto = await this.conector.conAloha(empresa, (llamar) =>
          llamar('get_payment_links', {
            booking_ids: [
              ...new Set(van.map((l) => l.reserva.aloha_reserva_id)),
            ],
          }),
        );
        if (!visto) return;
        for (const l of van) await this.siPago(empresa, l, visto);
      }
    } catch (error) {
      this.logger.warn(`sin mirar los late check-out: ${mensajeDe(error)}`);
    }
  }

  /** Una que falla no frena al resto. */
  private async siPago(empresa: number, l: LatePorPagar, visto: unknown) {
    try {
      const link = linksDe(visto, l.reserva.aloha_reserva_id).find(
        (x) => x.url === l.link_pago,
      );
      if (link?.estado === 'completed')
        await this.pagado(empresa, l.conversacion_id, l.reserva, l);
    } catch (error) {
      this.logger.warn(
        `el late check-out ${String(l.id)}: ${mensajeDe(error)}`,
      );
    }
  }

  private async pagado(
    empresa: number,
    chatId: number,
    r: { nombre: string; salida: string },
    late: LateCheckout,
    ensayo = false,
  ) {
    const listo = await this.repo.pasar(empresa, chatId, late, {
      estado: 'pagado',
    });
    if (!listo) return;
    await this.nota(
      empresa,
      chatId,
      `${ensayo ? 'Ensayo: pago simulado' : 'Aloha registró el pago'} del late check-out: ${pesos(Number(listo.monto))}.`,
      EVENTIA,
    );
    await this.alPagar?.(empresa, chatId, r, listo);
  }

  /** En un ensayo, hace como que lo pagó. */
  async simularPago(empresa: number, chatId: number): Promise<void> {
    const r = await this.pagos.guardada(empresa, chatId);
    if (r?.late?.estado !== 'por_pagar' || !esSimulada(r))
      throw new ConflictException(
        'No hay un late check-out simulado por pagar.',
      );
    await this.pagado(empresa, chatId, r, r.late, true);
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
