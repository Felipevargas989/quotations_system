import { ConflictException, Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { AlcanceDeRecepcion } from 'src/clients/alcance-de-recepcion';
import { mensajeDe as explicar } from 'src/logging/mensaje-de-error';
import { ChoquesDeFechaService } from 'src/quotations/choques/choques.service';
import {
  quedaDeBorrador,
  SeguimientoConBeliaService,
  sobreCual,
} from 'src/quotations/envio-belia/seguimiento-con-belia.service';
import { sumarDias } from 'src/quotations/generar/fechas';
import { fechaEnChile } from 'src/quotations/seguimiento/elegibles';
import { aTexto } from 'src/quotations/seguimiento/outlook';
import type { User } from 'src/users/entities/user.entity';
import { ConversacionesRepository } from '../conversaciones.repository';
import { HiloAlChat } from '../correo/hilo-al-chat.service';
import { comoCorreo } from '../correo/redactar';
import { NuevoChatService } from '../nuevo-chat/nuevo-chat.service';
import { correoDeVerdad } from '../simulado';
import {
  aQuienEscribirle,
  esSuChat,
  mensajeDe,
  notaParaElChat,
  repartir,
  type Reparto,
} from './reglas';
import { SeguimientoPorWhatsappService } from './seguimiento-por-whatsapp.service';
import {
  SeguimientoPorWhatsappRepository,
  type CotizacionParaEscribir,
  type NotaDeUna,
} from './seguimiento.repository';

/** Hasta dónde se mira si contestó por Comunicaciones: el módulo es de
 *  diciembre de 2026 y más atrás no cambia la cuenta. */
const DIAS_DE_CHATS = 180;
/** Un borrador que lleva más de un mes en Outlook ya no cuenta. */
const DIAS_DE_BORRADOR = 30;
/** Lo que se muestra de cada correo del hilo. */
const TOPE_DEL_CORREO = 1200;

export interface FilaDeSeguimiento extends Reparto {
  id: string;
  quotation_number: number;
  cliente: string;
  contacto: string;
  telefono: string | null;
  evento: string | null;
  /** Lo que saldría por WhatsApp: el texto lo aprueba Meta y no se cambia. */
  texto: string | null;
}

export interface CorreoRevisado {
  texto: string;
  asunto: string;
  sobre: string | null;
  nota: string;
  resumen: string;
}

/**
 * «GENERAR SEGUIMIENTOS» (doc 28 §91; Felipe, 27-12-2026): una ventana para
 * ver qué se le escribe a cada uno, con su hilo, y enviarlo. No quedan
 * borradores, salvo en el buzón personal de otra persona.
 */
@Injectable()
export class RevisarSeguimientosService {
  /** Dos clics, o dos personas, no mandan dos. */
  private readonly saliendo = new Set<string>();

  constructor(
    private readonly repo: SeguimientoPorWhatsappRepository,
    private readonly chats: ConversacionesRepository,
    private readonly nuevo: NuevoChatService,
    private readonly whatsapp: SeguimientoPorWhatsappService,
    private readonly correos: SeguimientoConBeliaService,
    private readonly alChat: HiloAlChat,
    private readonly alcance: AlcanceDeRecepcion,
    private readonly choques: ChoquesDeFechaService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(RevisarSeguimientosService.name);
  }

  private async filas(
    user: User,
    lista: CotizacionParaEscribir[],
  ): Promise<FilaDeSeguimiento[]> {
    const empresa = user.company_id;
    const hoy = fechaEnChile();
    const [notas, chats, borradores, conTope, { canales }] = await Promise.all([
      this.repo.notas(
        lista.map((q) => q.id),
        empresa,
      ),
      this.repo.escribieron(empresa, sumarDias(hoy, -DIAS_DE_CHATS)),
      this.repo.borradores(empresa, sumarDias(hoy, -DIAS_DE_BORRADOR)),
      this.choques.cotizacionesConTope(empresa),
      this.nuevo.opciones(user),
    ]);
    const deCada = new Map<string, NotaDeUna[]>();
    for (const n of notas)
      deCada.set(n.quotation_id, [...(deCada.get(n.quotation_id) ?? []), n]);
    return lista.flatMap((q) => {
      const { telefono, nombre } = aQuienEscribirle(q);
      const suyo = chats.find((c) => esSuChat(q, c));
      const r = repartir(q, {
        notas: deCada.get(q.id) ?? [],
        hoy,
        conTope: conTope.has(q.id),
        borradorEn: borradores.get(q.id) ?? null,
        escribio: suyo
          ? {
              en: suyo.ultimo_del_cliente_en,
              chat: suyo.id,
              por: suyo.canal.tipo,
            }
          : null,
        hayWhatsapp: canales.length > 0,
      });
      if (!r) return [];
      return [
        {
          ...r,
          id: q.id,
          quotation_number: q.quotation_number,
          cliente: q.clients?.name?.trim() ?? '',
          contacto: nombre,
          telefono: telefono && `+${telefono}`,
          evento: q.event_date?.slice(0, 10) ?? null,
          texto: r.via === 'whatsapp' ? mensajeDe(q, hoy).texto : null,
        },
      ];
    });
  }

  /** Todas las que piden algo hoy, las que más esperan primero. */
  async lista(user: User): Promise<FilaDeSeguimiento[]> {
    const filas = await this.filas(
      user,
      await this.repo.vivas(user.company_id),
    );
    const ve = (await this.alcance.tiposDelCargo(user))
      ? await Promise.all(
          filas.map((f) => this.alcance.veLaCotizacion(user, f.id)),
        )
      : null;
    return filas
      .filter((_, i) => !ve || ve[i])
      .sort((a, b) => b.van - a.van || a.quotation_number - b.quotation_number);
  }

  /** La cotización, si de verdad le toca por esa vía. Se mira de nuevo: entre
   *  que se abrió la ventana y el clic pudo pasar algo. */
  private async exigir(
    user: User,
    id: string,
    via: 'correo' | 'whatsapp',
  ): Promise<CotizacionParaEscribir> {
    await this.alcance.exigirElTipo(user, id);
    const q = await this.repo.cotizacion(id, user.company_id);
    const fila = q && (await this.filas(user, [q])).at(0);
    if (!q || fila?.via !== via)
      throw new ConflictException(
        `No salió. ${fila?.motivo ?? 'Ya no le toca un seguimiento'}.`,
      );
    return q;
  }

  /** Lo que se le escribiría por correo, con su hilo a la vista. */
  async escribir(user: User, id: string) {
    await this.exigir(user, id, 'correo');
    const e = await this.correos.escribir(id, user, {
      aPedido: true,
      soloLeer: true,
    });
    if ('motivo' in e)
      return {
        motivo: e.motivo,
        // Leyó el hilo y vio más de lo que hay en la bitácora.
        grupo: /toca llamar/i.test(e.motivo)
          ? ('llamar' as const)
          : ('todavia_no' as const),
        correo: null,
      };
    return {
      motivo: null,
      grupo: 'enviar' as const,
      correo: {
        buzon: e.buzon,
        para: e.para,
        cc: e.cc,
        sobre: sobreCual(e.decision),
        asunto: e.hilo[0]?.asunto ?? e.asunto,
        // Una línea en blanco entre párrafos: así vuelve a ser párrafo al
        // enviarlo (`comoCorreo`).
        texto: aTexto(e.html.replace(/<\/p>/gi, '</p><br>')),
        resumen: e.resumen,
        nota: e.nota,
        /** Es el buzón personal de otra persona: lo envía ella. */
        queda_de_borrador: quedaDeBorrador(e, user),
        hilo: e.hilo.map((m) => ({
          id: m.id,
          de: m.de,
          fecha: m.fecha,
          texto: m.texto.trim().slice(0, TOPE_DEL_CORREO),
        })),
      },
    };
  }

  private async deAUno<T>(clave: string, tarea: () => Promise<T>): Promise<T> {
    if (this.saliendo.has(clave))
      throw new ConflictException('Ya se está enviando.');
    this.saliendo.add(clave);
    try {
      return await tarea();
    } finally {
      this.saliendo.delete(clave);
    }
  }

  porCorreo(user: User, id: string, c: CorreoRevisado) {
    return this.deAUno(id, async () => {
      const q = await this.exigir(user, id, 'correo');
      const e = await this.correos.enviarRevisado(id, user, {
        ...c,
        html: comoCorreo(c.texto),
        deVerdad: correoDeVerdad(),
      });
      const borrador = !!e.solo_borrador;
      return {
        accion: borrador ? ('borrador' as const) : ('enviado' as const),
        para: e.para,
        buzon: e.buzon,
        chat: borrador ? null : await this.abrirChat(user, q, e, c.texto),
      };
    });
  }

  porWhatsapp(user: User, id: string) {
    return this.deAUno(id, async () => {
      await this.exigir(user, id, 'whatsapp');
      // Que no lleve otro sin contestar ya lo miró `exigir`.
      return this.whatsapp.enviar(user, id, { otra_vez: true });
    });
  }

  /** Ya salió: si el chat falla no se devuelve error, o lo mandarían de
   *  nuevo. */
  private async abrirChat(
    user: User,
    q: CotizacionParaEscribir,
    e: Awaited<ReturnType<SeguimientoConBeliaService['enviarRevisado']>>,
    texto: string,
  ): Promise<number | null> {
    const empresa = user.company_id;
    try {
      const chat = await this.alChat.abrir(empresa, {
        buzon: e.buzon,
        hilo: e.hilo_id ?? e.borrador_id,
        id: e.borrador_id,
        asunto: e.asunto,
        texto,
        para: e.para,
        copia: e.cc,
        nombre: aQuienEscribirle(q).nombre || null,
        autor: { id: user.id, nombre: user.full_name ?? 'Equipo' },
      });
      if (!chat) return null;
      await this.chats.anotar(chat, empresa, notaParaElChat(q), {
        id: null,
        nombre: 'Bela',
      });
      if (q.client_id)
        await this.chats.cambiar(chat, empresa, { client_id: q.client_id });
      return chat;
    } catch (error) {
      this.logger.error(
        `N° ${String(q.quotation_number)}: salió el correo y no se abrió su chat: ${explicar(error)}`,
      );
      return null;
    }
  }
}
