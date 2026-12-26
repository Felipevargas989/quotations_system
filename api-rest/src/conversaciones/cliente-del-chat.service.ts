import { Injectable, NotFoundException } from '@nestjs/common';
import { permisosDelCargo } from 'src/auth/permisos';
import { AlcanceDeRecepcion } from 'src/clients/alcance-de-recepcion';
import { ClientsService } from 'src/clients/clients.service';
import type { CoincidenciaCliente } from 'src/clients/coincidencias';
import { SaldosDeEventosService } from 'src/payments/saldos-de-eventos.service';
import type { User } from 'src/users/entities/user.entity';
import { CabanasDelCliente } from './cabanas-del-cliente.service';
import {
  ConversacionesRepository,
  type ClienteReconocido,
  type Conversacion,
  type CotizacionDelCliente,
} from './conversaciones.repository';

const CORREO = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
/** Un celular chileno, con o sin +56 y con separadores. */
const CELULAR = /(?<!\d)(?:\+?56[\s.-]*)?9[\s.-]*(?:\d[\s.-]*){7}\d(?!\d)/g;
/** Solo una venta cerrada tiene plata por cobrar. */
const CON_SALDO = new Set(['aceptada', 'realizada']);

/** El último correo y el último celular que escribió el cliente. */
export const datosEscritos = (
  textos: string[],
): { correo?: string; celular?: string } => {
  const todo = textos.join('\n');
  return {
    correo: todo.match(CORREO)?.pop(),
    celular: todo.match(CELULAR)?.pop(),
  };
};

export type CotizacionEnElChat = CotizacionDelCliente & {
  pagado: number | null;
  saldo: number | null;
};

export interface FichaDelCliente {
  cliente: ClienteReconocido | null;
  /** Clientes parecidos, si todavía no se reconoce. */
  sugeridos: CoincidenciaCliente[];
  cotizaciones: CotizacionEnElChat[];
  /** Falso: su cargo no ve las cotizaciones de este cliente. */
  ve_cotizaciones: boolean;
  otros_chats: Conversacion[];
}

/**
 * QUIÉN ES EL DEL CHAT (doc 28 §16, 22-12-2026). Eventia sugiere; lo confirma
 * una persona: un nombre parecido o un teléfono heredado no bastan para
 * mostrar las cotizaciones de alguien.
 *
 * Los permisos son los de siempre: las cotizaciones con «Cotizaciones» y de
 * los tipos de cliente que trabaja el cargo (doc 22 §9), y los otros chats
 * de los canales que ve (doc 28 §14).
 */
@Injectable()
export class ClienteDelChat {
  constructor(
    private readonly repo: ConversacionesRepository,
    private readonly clientes: ClientsService,
    private readonly alcance: AlcanceDeRecepcion,
    private readonly saldos: SaldosDeEventosService,
    private readonly enAloha: CabanasDelCliente,
  ) {}

  /** Sus reservas de cabaña (doc 28 §36). Aparte de la ficha, para que no la
   *  frene Aloha. El teléfono de WhatsApp basta: es quien escribe. */
  async cabanas(user: User, c: Conversacion, telefono?: string) {
    const cliente = c.client_id
      ? await this.repo.cliente(c.client_id, user.company_id)
      : null;
    return this.enAloha.de(
      user.company_id,
      [cliente?.email],
      [cliente?.phone, telefono],
    );
  }

  async ficha(
    user: User,
    c: Conversacion,
    canales: number[],
    telefono?: string,
  ): Promise<FichaDelCliente> {
    const cliente = c.client_id
      ? await this.repo.cliente(c.client_id, user.company_id)
      : null;
    if (!cliente)
      return {
        cliente: null,
        sugeridos: await this.sugeridos(user, c, telefono),
        cotizaciones: [],
        ve_cotizaciones: false,
        otros_chats: [],
      };
    const [trabaja, otros] = await Promise.all([
      this.alcance.trabaja(user, cliente.client_type),
      this.repo.otrosChats(user.company_id, cliente.id, c.id, canales),
    ]);
    const ve =
      trabaja &&
      (user.permisos ?? permisosDelCargo(user.role)).includes('cotizaciones');
    return {
      cliente,
      sugeridos: [],
      cotizaciones: ve ? await this.cotizaciones(user, cliente.id) : [],
      ve_cotizaciones: ve,
      otros_chats: otros,
    };
  }

  private async sugeridos(user: User, c: Conversacion, telefono?: string) {
    const mensajes = await this.repo.mensajes(c.id, user.company_id);
    const { correo, celular } = datosEscritos(
      mensajes.filter((m) => m.autor === 'cliente').map((m) => m.texto ?? ''),
    );
    return this.clientes.coincidencias(
      {
        name: c.contacto_nombre ?? '',
        email: c.contacto_correo ?? correo,
        phone: telefono ?? celular,
      },
      user.company_id,
    );
  }

  private async cotizaciones(
    user: User,
    clienteId: string,
  ): Promise<CotizacionEnElChat[]> {
    const filas = await this.repo.cotizaciones(clienteId, user.company_id);
    const saldos = await this.saldos.de(
      user.company_id,
      filas
        .filter((q) => CON_SALDO.has(q.quotation_status))
        .map((q) => ({ id: q.id, total: Number(q.total_amount) || 0 })),
    );
    return filas.map((q) => ({
      ...q,
      pagado: saldos.get(q.id)?.neto ?? null,
      saldo: saldos.get(q.id)?.saldo ?? null,
    }));
  }

  /** «Es este cliente»; con `null`, se quita. */
  async enlazar(user: User, chat: number, clienteId: string | null) {
    if (clienteId && !(await this.repo.cliente(clienteId, user.company_id)))
      throw new NotFoundException('Ese cliente no existe.');
    await this.repo.cambiar(chat, user.company_id, { client_id: clienteId });
    return { ok: true };
  }
}
