import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PinoLogger } from 'nestjs-pino';
import { ConectorDeAlohaService } from 'src/aloha/conector/conector.service';
import { RechazoDeAloha } from 'src/aloha/conector/mcp';
import { EstadiasDeAlohaService } from 'src/aloha/estadias.service';
import { mensajeDe } from 'src/logging/mensaje-de-error';
import { hoyEnChile } from 'src/oportunidades/analisis/comun';
import type { User } from 'src/users/entities/user.entity';
import {
  ConversacionesRepository,
  type Mensaje,
} from '../conversaciones.repository';
import { fichaDe, huespedDe, yaVioElTotal } from './datos-del-cliente';
import { esSimulada, plazoDePago, unaNoche } from './links';
import {
  ReservasDelChatRepository,
  type DatosDeReserva,
  type EstadoDeReserva,
  type Quien,
  type ReservaDelChat,
} from './reservas.repository';

/** Aloha contesta en segundos: pasado esto, el motor se cayó a medio camino. */
const CREANDO_MS = 120_000;

const registro = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' ? (v as Record<string, unknown>) : {};

/** El total de la vista previa: «48.000 CLP». */
const totalDeLaVista = (vista: unknown): number | null => {
  const cambios = registro(registro(vista).preview).changes;
  const total = (Array.isArray(cambios) ? (cambios as unknown[]) : [])
    .map(registro)
    .find((c) => c.field === 'total')?.to;
  return typeof total === 'string' && total.endsWith(' CLP')
    ? Number(total.replace(/\D/g, ''))
    : null;
};

const idDeLaReserva = (r: unknown): string | null => {
  const x = registro(r);
  const id = [x.booking, registro(x.result).booking, x.result, x]
    .map((v) => registro(v).id)
    .find((v) => typeof v === 'string' && v);
  return (id as string | undefined) ?? null;
};

/**
 * LA RESERVA DESDE EL CHAT (doc 28 §22, sprint 8). BelIA la prepara con lo que
 * el cliente escribió; una persona la aprueba y Eventia la crea en Aloha.
 * A `reservar` llegan la puerta del equipo y BelIA cuando atiende sola (§26).
 */
@Injectable()
export class ReservasDelChatService {
  constructor(
    private readonly repo: ReservasDelChatRepository,
    private readonly chats: ConversacionesRepository,
    private readonly estadias: EstadiasDeAlohaService,
    private readonly conector: ConectorDeAlohaService,
    private readonly config: ConfigService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(ReservasDelChatService.name);
  }

  /** Si reservar en Aloha está prendido en este motor. */
  get puedeReservar(): boolean {
    return this.conector.puedeReservar;
  }

  /** Revisa lo que pide BelIA. No guarda ni reserva nada. */
  async preparar(
    companyId: number,
    pedido: Record<string, unknown>,
    mensajes: Mensaje[],
    telefono: string | null = null,
  ): Promise<{ datos: DatosDeReserva } | { problema: string }> {
    const huesped = huespedDe(pedido, mensajes, telefono);
    if ('problema' in huesped) return huesped;
    const estadia = await this.cotizar(companyId, {
      llegada: typeof pedido.llegada === 'string' ? pedido.llegada : '',
      salida: typeof pedido.salida === 'string' ? pedido.salida : '',
      personas: Number(pedido.personas),
      almuerzo: pedido.con_almuerzo === true,
    });
    if ('problema' in estadia) return estadia;
    if (!yaVioElTotal(estadia.total, mensajes))
      return {
        problema: `El cliente todavía no ha visto este valor: ${estadia.cabana}, ${estadia.tarifa}, $${estadia.total.toLocaleString('es-CL')} en total. Dáselo y pregúntale si la reservamos.`,
      };
    return { datos: { ...estadia, ...huesped } };
  }

  private async cotizar(
    companyId: number,
    p: {
      llegada: string;
      salida: string;
      personas: number;
      almuerzo: boolean;
    },
  ) {
    const visto = await this.estadias.ver(
      companyId,
      p.llegada,
      p.salida,
      p.personas,
      hoyEnChile(),
    );
    if ('problema' in visto) return visto;
    const c = visto.cabanas.at(0);
    if (!c) return { problema: visto.aviso ?? 'No queda cabaña.' };
    const o = c.opciones.find((x) => /almuerzo/i.test(x.tarifa) === p.almuerzo);
    if (o?.minimo_de_noches)
      return { problema: `El mínimo es de ${o.minimo_de_noches} noches.` };
    if (o?.no_se_vende)
      return { problema: `${o.tarifa}: ${o.no_se_vende} Ofrécele la otra.` };
    if (!o?.total)
      return { problema: 'Esa opción no tiene valor: pasa el chat.' };
    return {
      unidad_id: c.unidad_id,
      cabana: c.cabana,
      tarifa_id: o.tarifa_id,
      tarifa: o.tarifa,
      llegada: visto.llegada,
      salida: visto.salida,
      personas: p.personas,
      total: o.total,
    };
  }

  guardar(
    companyId: number,
    chatId: number,
    mensajeId: number,
    datos: DatosDeReserva,
  ) {
    return this.repo.guardar(companyId, chatId, mensajeId, datos);
  }

  /** Lo que ve el equipo en el chat. */
  async delChat(companyId: number, chatId: number) {
    const r = await this.repo.delChat(companyId, chatId);
    if (!r) return null;
    const colgada =
      r.estado === 'creando' &&
      Date.now() - new Date(r.resuelta_en ?? 0).getTime() > CREANDO_MS;
    return {
      ...r,
      // Los códigos de Aloha no salen a la pantalla.
      unidad_id: undefined,
      tarifa_id: undefined,
      aloha_reserva_id: undefined,
      link_pedido_en: undefined,
      total: Number(r.total),
      una_noche: unaNoche(r),
      link_monto: r.link_monto === null ? null : Number(r.link_monto),
      pagado: r.pagado === null ? null : Number(r.pagado),
      estado: colgada ? ('por_revisar' as const) : r.estado,
      simulada: esSimulada(r),
      se_puede: esSimulada(r) || this.conector.puedeReservar,
    };
  }

  async descartar(user: User, chatId: number, id: number): Promise<void> {
    await this.repo.pasar(user.company_id, chatId, id, 'preparada', {
      estado: 'descartada',
      resuelta_por: user.id,
      resuelta_por_nombre: user.full_name,
    });
  }

  /** La aprobó una persona, o BelIA si atiende sola: se revisa de nuevo y se
   *  crea en Aloha. `simulada`, en un ensayo: se revisa igual, no se crea. */
  async reservar(
    user: Quien,
    chatId: number,
    id: number,
    simulada = false,
  ): Promise<void> {
    if (!simulada && !this.conector.puedeReservar)
      throw new BadRequestException(
        'Reservar en Aloha desde el chat todavía está apagado.',
      );
    const r = await this.repo.pasar(user.company_id, chatId, id, 'preparada', {
      estado: 'creando',
      resuelta_por: user.id,
      resuelta_por_nombre: user.full_name,
    });
    if (!r) throw new ConflictException('Esa reserva ya la vio otra persona.');

    const quedar = (estado: EstadoDeReserva, mas = {}) =>
      this.repo.pasar(user.company_id, chatId, id, 'creando', {
        estado,
        ...mas,
      });

    let confirmando = false;
    let creada: unknown;
    try {
      const ahora = await this.cotizar(user.company_id, {
        llegada: r.llegada,
        salida: r.salida,
        personas: r.personas,
        almuerzo: /almuerzo/i.test(r.tarifa),
      });
      if (
        'problema' in ahora ||
        ahora.total !== Number(r.total) ||
        ahora.unidad_id !== r.unidad_id ||
        ahora.tarifa_id !== r.tarifa_id
      ) {
        await quedar('vencida');
        throw new ConflictException(
          'problema' in ahora
            ? `Ya no se puede reservar: ${ahora.problema}`
            : 'La cabaña o su valor cambiaron desde que se le dijo al cliente. No se reservó.',
        );
      }
      if (simulada) {
        await quedar('reservada', { vence_en: plazoDePago(r.llegada) });
        return;
      }
      creada = await this.conector.paraReservar(
        user.company_id,
        async (llamar) => {
          confirmando = false;
          const ficha = fichaDe(
            r,
            await llamar('list_guests', { search: r.correo }),
          );
          const vista = await llamar(
            'prepare_create_booking',
            this.pedidoDe(r, user, ficha),
          );
          if (totalDeLaVista(vista) !== Number(r.total))
            throw new RechazoDeAloha('el total de Aloha no es el del chat');
          confirmando = true;
          return llamar('confirm_action', {
            confirmation_id: registro(vista).confirmation_id,
          });
        },
      );
      if (creada === null) throw new RechazoDeAloha('no está conectado');
    } catch (error) {
      if (error instanceof ConflictException) throw error;
      this.logger.warn(
        `la reserva ${id} no quedó en Aloha: ${mensajeDe(error)}`,
      );
      // Sin respuesta después de confirmar, puede haber quedado creada.
      if (confirmando && !(error instanceof RechazoDeAloha)) {
        await quedar('por_revisar');
        throw new BadGatewayException(
          'Aloha no contestó. Mira en Aloha si la reserva quedó antes de hacer otra.',
        );
      }
      await quedar('preparada');
      throw new BadGatewayException(
        mensajeDe(error).includes('GUEST_DUPLICATE_DETECTED')
          ? 'Aloha ya tiene ese correo o teléfono en la ficha de otra persona. Haz esta reserva en Aloha.'
          : 'Aloha no aceptó la reserva. No quedó creada.',
      );
    }

    const alohaId = idDeLaReserva(creada);
    if (!alohaId) {
      this.logger.warn(
        `Aloha confirmó sin número: trajo ${Object.keys(registro(creada)).join(', ')}`,
      );
      await quedar('por_revisar');
      return;
    }
    await quedar('reservada', {
      aloha_reserva_id: alohaId,
      vence_en: plazoDePago(r.llegada),
    });
    await this.chats
      .anotar(
        chatId,
        user.company_id,
        `Reservada en Aloha: ${r.cabana}, ${r.llegada} a ${r.salida}, $${Number(r.total).toLocaleString('es-CL')}. Falta el pago.`,
        { id: user.id, nombre: user.full_name },
      )
      .catch((error: unknown) =>
        this.logger.warn(
          `sin la nota de la reserva ${id}: ${mensajeDe(error)}`,
        ),
      );
  }

  private pedidoDe(r: ReservaDelChat, user: Quien, ficha: string | null) {
    return {
      property_id: (this.config.get<string>('ALOHA_PROPIEDAD') ?? '').trim(),
      unit_id: r.unidad_id,
      rate_plan_id: r.tarifa_id,
      start_date: r.llegada,
      end_date: r.salida,
      adults: r.personas,
      ...(ficha
        ? { guest_id: ficha }
        : {
            new_guest: {
              first_name: r.nombre,
              last_name: r.apellido,
              email: r.correo,
              phone: r.telefono,
            },
          }),
      contact_email: r.correo,
      contact_phone: r.telefono,
      notes: `Desde el chat de Eventia. La preparó BelIA y la aprobó ${user.full_name}.`,
    };
  }
}
