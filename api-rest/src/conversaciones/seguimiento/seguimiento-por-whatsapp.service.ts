import { Injectable, NotFoundException } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { AlcanceDeRecepcion } from 'src/clients/alcance-de-recepcion';
import { mensajeDe as explicar } from 'src/logging/mensaje-de-error';
import { QuotationFollowupsService } from 'src/quotation-followups/quotation-followups.service';
import { ChoquesDeFechaService } from 'src/quotations/choques/choques.service';
import {
  compromisoVivo,
  fechaEnChile,
} from 'src/quotations/seguimiento/elegibles';
import { correosDeLaCotizacion } from 'src/quotations/seguimiento/ultimo-correo';
import type { User } from 'src/users/entities/user.entity';
import { ConversacionesRepository } from '../conversaciones.repository';
import { NuevoChatService } from '../nuevo-chat/nuevo-chat.service';
import { puedeDejarselo } from '../sola/quien-atiende';
import {
  aQuienEscribirle,
  esSeguimiento,
  mensajeDe,
  notaDeEnviado,
  notaDeNoLlego,
  porQueNoVaPorWhatsapp,
  yaSeLeEnvio,
} from './reglas';
import {
  SeguimientoPorWhatsappRepository,
  type CotizacionParaEscribir,
  type NotaDeUna,
} from './seguimiento.repository';

const DIA_MS = 86_400_000;
/** Con mensajes más nuevos que esto, se sigue esa conversación. */
const RECIENTE_MS = 7 * DIA_MS;

const hace = (ms: number) => new Date(Date.now() - ms).toISOString();

export interface ResultadoPorWhatsapp {
  quotation_number: number;
  /** `abierto`: escribió hace menos de 24 horas, se le responde libre. */
  accion: 'enviado' | 'abierto' | 'saltada';
  motivo: string | null;
  chat: number | null;
}

/**
 * EL SEGUIMIENTO POR WHATSAPP (doc 28 §90): el botón de la ficha y «Generar
 * seguimientos» cuando el correo no es la vía. Sale con una plantilla, queda
 * en Comunicaciones y en la bitácora, y no se insiste.
 */
@Injectable()
export class SeguimientoPorWhatsappService {
  /** Dos clics, o dos personas, no mandan dos. */
  private readonly saliendo = new Set<string>();
  private readonly revisando = new Set<number>();

  constructor(
    private readonly repo: SeguimientoPorWhatsappRepository,
    private readonly chats: ConversacionesRepository,
    private readonly nuevo: NuevoChatService,
    private readonly bitacora: QuotationFollowupsService,
    private readonly alcance: AlcanceDeRecepcion,
    private readonly choques: ChoquesDeFechaService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(SeguimientoPorWhatsappService.name);
  }

  /** Las que vencieron y no van por correo, las más vencidas primero. */
  async pendientes(user: User) {
    const { canales } = await this.nuevo.opciones(user);
    if (!canales.length) return [];
    const empresa = user.company_id;
    const [vivas, conTope] = await Promise.all([
      this.repo.vivas(empresa),
      this.choques.cotizacionesConTope(empresa),
    ]);
    const hoy = fechaEnChile();
    const notas = new Map<string, NotaDeUna[]>();
    for (const n of await this.repo.notas(
      vivas.map((q) => q.id),
      empresa,
    ))
      notas.set(n.quotation_id, [...(notas.get(n.quotation_id) ?? []), n]);
    const tocan = vivas.filter((q) => {
      const suyas = notas.get(q.id) ?? [];
      return (
        !conTope.has(q.id) &&
        !yaSeLeEnvio(suyas) &&
        !porQueNoVaPorWhatsapp(q, suyas, hoy)
      );
    });
    const ve = (await this.alcance.tiposDelCargo(user))
      ? await Promise.all(
          tocan.map((q) => this.alcance.veLaCotizacion(user, q.id)),
        )
      : null;
    return tocan
      .filter((_, i) => !ve || ve[i])
      .map((q) => {
        const vivo = compromisoVivo(notas.get(q.id) ?? []);
        const proximo = (vivo?.next_contact_date ?? '').slice(0, 10);
        return {
          id: q.id,
          quotation_number: q.quotation_number,
          estado: q.quotation_status,
          cliente: q.clients?.name ?? '',
          tipo_evento: q.event_type,
          proximo,
          dias_vencido: Math.round(
            (Date.parse(hoy) - Date.parse(proximo)) / DIA_MS,
          ),
          nota: (vivo?.note ?? '').trim(),
        };
      })
      .sort((a, b) => b.dias_vencido - a.dias_vencido);
  }

  private async leer(user: User, id: string) {
    await this.alcance.exigirElTipo(user, id);
    const q = await this.repo.cotizacion(id, user.company_id);
    if (!q) throw new NotFoundException('Cotización no encontrada.');
    const [notas, { canales }] = await Promise.all([
      this.repo.notas([id], user.company_id),
      this.nuevo.opciones(user),
    ]);
    const { telefono, nombre } = aQuienEscribirle(q);
    const chats = telefono
      ? await this.repo.chats(telefono, user.company_id)
      : [];
    return { q, notas, canal: canales.at(0) ?? null, telefono, nombre, chats };
  }

  /** Cómo saldría: lo que se ve antes de apretar «Enviar». */
  async ver(user: User, id: string) {
    const { q, notas, canal, telefono, nombre, chats } = await this.leer(
      user,
      id,
    );
    const suyo = chats.find((c) => c.canal_id === canal?.id);
    const ultimo = Date.parse(suyo?.ultimo_del_cliente_en ?? '') || 0;
    return {
      canal,
      telefono: telefono && `+${telefono}`,
      nombre,
      texto: mensajeDe(q, fechaEnChile()).texto,
      ya_enviado: yaSeLeEnvio(notas),
      /** Su chat, si se le puede responder libre. */
      abierto: suyo && Date.now() - ultimo < DIA_MS ? suyo.id : null,
    };
  }

  /** `tanda`: va con «Generar seguimientos», sin que nadie lo mire uno a uno. */
  async enviar(
    user: User,
    id: string,
    o: { tanda?: boolean; otra_vez?: boolean } = {},
  ): Promise<ResultadoPorWhatsapp> {
    const { q, notas, canal, telefono, nombre, chats } = await this.leer(
      user,
      id,
    );
    const saltada = (motivo: string): ResultadoPorWhatsapp => ({
      quotation_number: q.quotation_number,
      accion: 'saltada',
      motivo,
      chat: null,
    });
    if (!canal) return saltada('no hay un WhatsApp desde donde escribir.');
    if (!telefono || !nombre)
      return saltada('el cliente no tiene un celular anotado.');
    if (!o.otra_vez && yaSeLeEnvio(notas))
      return saltada('ya se le hizo un seguimiento por WhatsApp.');
    const hoy = fechaEnChile();
    if (o.tanda) {
      const no = porQueNoVaPorWhatsapp(q, notas, hoy);
      if (no) return saltada(no);
      if ((await this.choques.cotizacionesConTope(user.company_id)).has(id))
        return saltada('tiene tope de calendario con una aceptada.');
      if (
        await this.repo.conversaron(
          chats.map((c) => c.id),
          user.company_id,
          hace(RECIENTE_MS),
        )
      )
        return saltada(
          'ya hay una conversación por WhatsApp de esta semana: síguela ahí.',
        );
    }
    // Por teléfono: dos cotizaciones de la misma persona tampoco salen juntas.
    const turno = `${String(user.company_id)}:${telefono}`;
    if (this.saliendo.has(turno)) return saltada('ya se está enviando.');
    this.saliendo.add(turno);
    try {
      const { plantilla, tema } = mensajeDe(q, hoy);
      const r = await this.nuevo.escribir(user, {
        canal: canal.id,
        telefono: `+${telefono}`,
        nombre,
        plantilla,
        tema,
      });
      const chat = r.conversacion?.id ?? null;
      if (r.motivo) return { ...saltada(r.motivo), chat };
      if (r.enviado && chat) {
        const antes = chats.find((c) => c.canal_id === canal.id);
        await this.anotar(user, q, notas, canal.nombre, hoy);
        await this.alChat(user, q, chat, canal.id, !antes?.asignada_a);
      }
      return {
        quotation_number: q.quotation_number,
        accion: r.abierto ? 'abierto' : 'enviado',
        motivo: null,
        chat,
      };
    } finally {
      this.saliendo.delete(turno);
    }
  }

  /** Ya salió: si algo de esto falla no se devuelve error, o lo mandarían de
   *  nuevo. */
  private async anotar(
    user: User,
    q: CotizacionParaEscribir,
    notas: NotaDeUna[],
    canal: string,
    hoy: string,
  ) {
    const sigue = esSeguimiento(q, hoy);
    try {
      await this.bitacora.crearComoBeliaAPedidoDe(user, {
        quotation_id: q.id,
        tipo: 'whatsapp',
        next_contact_date: null,
        note: sigue
          ? notaDeEnviado(canal)
          : `Mensaje por WhatsApp enviado desde ${canal}.`,
      });
      const vivo = sigue ? compromisoVivo(notas) : null;
      if (vivo)
        await this.bitacora.update(user, (vivo as NotaDeUna).id, {
          next_contact_done_at: new Date().toISOString(),
        });
    } catch (e) {
      this.logger.error(
        `N° ${String(q.quotation_number)}: salió el WhatsApp y no se anotó: ${explicar(e)}`,
      );
    }
  }

  /** El chat queda con su cliente, con lo que hay que saber, y a cargo de
   *  Bela si ella atiende ese número y no era de nadie. */
  private async alChat(
    user: User,
    q: CotizacionParaEscribir,
    chat: number,
    canalId: number,
    libre: boolean,
  ) {
    const empresa = user.company_id;
    try {
      const canal = (await this.chats.canales(empresa)).find(
        (c) => c.id === canalId,
      );
      await this.chats.anotar(
        chat,
        empresa,
        `Le escribimos por su cotización N° ${String(q.quotation_number)}: ${[
          q.event_type,
          q.event_date?.slice(0, 10),
          q.people_count && `${String(q.people_count)} personas`,
        ]
          .filter(Boolean)
          .join(
            ', ',
          )}. Si quiere confirmarla o cambiarla, lo ve una persona del equipo.`,
        { id: null, nombre: 'Bela' },
      );
      await this.chats.cambiar(chat, empresa, {
        ...(q.client_id && { client_id: q.client_id }),
        ...(libre &&
          canal?.belia === 'sola' &&
          puedeDejarselo(canal, user.role) && {
            estado: 'belia' as const,
            asignada_a: null,
            asignada_nombre: null,
            vuelve_a: null,
          }),
      });
    } catch (e) {
      this.logger.error(`chat ${String(chat)} a medias: ${explicar(e)}`);
    }
  }

  /** Meta los aceptó y después avisó que no llegaron: la cotización vuelve a
   *  pedir contacto, por correo si tiene y si no, con una llamada. Se mira al
   *  abrir Cotizaciones, igual que los borradores de Outlook (doc 18 §9). */
  async revisar(user: User): Promise<{ cambiaron: string[] }> {
    const empresa = user.company_id;
    const cambiaron: string[] = [];
    if (this.revisando.has(empresa)) return { cambiaron };
    this.revisando.add(empresa);
    try {
      for (const m of await this.repo.fallidos(empresa, hace(RECIENTE_MS))) {
        const numero = Number(/cotización N° (\d+)/.exec(m.texto)?.[1]);
        const q = numero ? await this.repo.porNumero(numero, empresa) : null;
        if (!q || !esSeguimiento(q, fechaEnChile())) continue;
        const enviado = yaSeLeEnvio(await this.repo.notas([q.id], empresa));
        // El que falló al tiro nunca se anotó como enviado; y uno posterior
        // puede haber llegado.
        const cerca =
          enviado &&
          Math.abs(Date.parse(enviado) - Date.parse(m.created_at)) < 300_000;
        if (!cerca) continue;
        await this.bitacora.crearComoBelia(empresa, {
          quotation_id: q.id,
          note: notaDeNoLlego(m.error ?? 'WhatsApp no lo entregó'),
          tipo: correosDeLaCotizacion(q).length ? 'correo' : 'llamada',
          // Desde ayer: vuelve hoy mismo a la lista.
          next_contact_date: fechaEnChile(new Date(Date.now() - DIA_MS)),
        });
        cambiaron.push(q.id);
      }
    } finally {
      this.revisando.delete(empresa);
    }
    return { cambiaron };
  }
}
