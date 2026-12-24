import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { AlohaClient } from 'src/aloha/aloha.client';
import { ConectorDeAlohaService } from 'src/aloha/conector/conector.service';
import {
  filaDeLaReserva,
  ReservasDeAlohaRepository,
} from 'src/aloha/reservas.repository';
import { PermisosService } from 'src/auth/permisos.service';
import { mensajeDe } from 'src/logging/mensaje-de-error';
import { hoyEnChile } from 'src/oportunidades/analisis/comun';
import type { User } from 'src/users/entities/user.entity';
import {
  ConversacionesRepository,
  type Canal,
} from '../conversaciones.repository';
import type { MensajeQueLlega } from '../meta/entrada';
import { ErrorDeMeta, MetaClient } from '../meta/meta.client';
import { SalidaDelChat } from '../salida.service';
import type { AvisosDto } from './avisos.dto';
import {
  AvisosRepository,
  type ChatQueEspera,
  type ConfigDeAvisos,
} from './avisos.repository';
import { CorreosPorResolver } from './correos-por-resolver.service';
import {
  avisoDeChat,
  avisoDelDia,
  avisoDePendientes,
  enUnaLinea,
  fechaLarga,
  queAvisoPide,
  resumenDelDia,
  type Estadia,
  type ParaElDia,
} from './textos';

/** Meta deja escribir libre 24 horas desde lo último que escribió el otro.
 *  Un minuto de resguardo: quien contesta a las 8:02 recibe el de las 8:00. */
const VENTANA_MS = 24 * 3_600_000 - 60_000;
const FUERA_DE_PLAZO = 131047;
const UNA_HORA = 3_600_000;
/** Aparte de los avisos: esos se reenvían tal cual. */
const PIDE_UN_OK =
  'Contéstame «ok» después de leerlos y mañana te llegan a la misma hora.';
const POR_CERRARSE =
  'Contéstame «ok» y mañana te llegan los avisos. Si no, WhatsApp no me deja escribirte hasta que me escribas tú.';

/** Las dos plantillas que hay que crear en Meta, en español (doc 28 §46). */
export const PLANTILLAS = {
  dia: 'aviso_del_dia',
  chat: 'chat_por_atender',
} as const;

/** Para no despertar a nadie. */
const ULTIMA_HORA = 20;

interface Sale {
  texto: string;
  plantilla: { nombre: string; datos: string[] };
}

const SIN_PLANTILLA = { nombre: '', datos: [] };

const horaEnChile = (ahora: Date): number =>
  Number(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'America/Santiago',
      hour: '2-digit',
      hourCycle: 'h23',
    }).format(ahora),
  );

/**
 * LOS AVISOS AL EQUIPO (doc 28 §46, Felipe, 24-12-2026): BelIA le escribe a
 * UN WhatsApp del complejo y de ahí el equipo lo reenvía. WhatsApp no deja
 * que un número conectado a la API escriba en grupos.
 *
 * Con la ventana de 24 horas abierta sale el texto entero; cerrada, una
 * plantilla corta con su botón, que al tocarlo la abre.
 */
@Injectable()
export class AvisosService {
  constructor(
    private readonly repo: AvisosRepository,
    private readonly chats: ConversacionesRepository,
    private readonly permisos: PermisosService,
    private readonly meta: MetaClient,
    private readonly salida: SalidaDelChat,
    private readonly aloha: AlohaClient,
    private readonly conector: ConectorDeAlohaService,
    private readonly reservas: ReservasDeAlohaRepository,
    private readonly correos: CorreosPorResolver,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(AvisosService.name);
  }

  // ---- La configuración ----

  private async canales(user: User): Promise<Canal[]> {
    return (
      await this.permisos.canalesQueVe(
        user,
        await this.chats.canales(user.company_id),
      )
    ).filter((c) => c.tipo === 'whatsapp' && c.activo);
  }

  async ver(user: User) {
    const [c, ultimo, canales] = await Promise.all([
      this.repo.de(user.company_id),
      this.repo.ultimo(user.company_id),
      this.canales(user),
    ]);
    return {
      canales: canales.map(({ id, nombre }) => ({ id, nombre })),
      canal_id: c?.canal_id ?? canales[0]?.id ?? null,
      telefono: c?.telefono ?? '',
      hora: c?.hora ?? 8,
      activo: c?.activo ?? false,
      dia: c?.dia ?? true,
      pendientes: c?.pendientes ?? true,
      chats: c?.chats ?? true,
      /** Puede recibir el texto entero ahora, sin plantilla. */
      abierta: !!c && this.abierta(c),
      ultimo,
    };
  }

  async guardar(user: User, dto: AvisosDto) {
    const canal = (await this.canales(user)).find((c) => c.id === dto.canal_id);
    if (!canal) throw new NotFoundException('Ese WhatsApp no está conectado.');
    const telefono = dto.telefono.replace(/\D/g, '');
    if (!/^\d{8,15}$/.test(telefono))
      throw new BadRequestException('Revisa el teléfono.');
    if (canal.nombre.replace(/\D/g, '').includes(telefono))
      throw new BadRequestException(
        'Ese es el mismo número desde el que escribe BelIA: elige otro.',
      );
    const antes = await this.repo.de(user.company_id);
    await this.repo.guardar(user.company_id, {
      ...dto,
      telefono,
      // Otro teléfono u otro canal: la ventana era de la conversación de antes.
      ...(antes &&
      (antes.telefono !== telefono || antes.canal_id !== dto.canal_id)
        ? { escribio_en: null }
        : {}),
    });
    return this.ver(user);
  }

  // ---- Los textos ----

  /** Los tres, como saldrían ahora. No manda nada. */
  async muestra(user: User) {
    const e = user.company_id;
    const [dia, pendientes, chats] = await Promise.all([
      this.delDia(e),
      this.dePendientes(e),
      this.repo.chats(e),
    ]);
    return {
      dia: avisoDelDia(dia),
      pendientes,
      chat: avisoDeChat(
        chats[0] ?? {
          nombre: 'Gladis',
          canal: 'messenger',
          que: 'cotización para 18 personas en enero',
        },
      ),
      /** No hay ninguno esperando: el del chat es un ejemplo. */
      chat_de_ejemplo: !chats.length,
    };
  }

  private async estadias(
    empresa: number,
    hoy: string,
  ): Promise<Estadia[] | null> {
    if (!this.conector.usaAloha(empresa)) return [];
    const haceUnMes = hoyEnChile(new Date(Date.now() - 30 * 24 * UNA_HORA));
    try {
      if (!this.aloha.conectado) throw new Error('sin conexión con Aloha');
      return (await this.aloha.llegadas(haceUnMes, hoy)).map(filaDeLaReserva);
    } catch (error) {
      this.logger.warn(`avisos sin Aloha: ${mensajeDe(error)}`);
    }
    // Lo guardado puede no estar al día: solo sirve si dice algo.
    const guardadas = await this.reservas.candidatas(empresa, haceUnMes);
    return guardadas.length ? guardadas : null;
  }

  private async delDia(empresa: number): Promise<ParaElDia> {
    const hoy = hoyEnChile();
    const [nombre, estadias, eventos, notas] = await Promise.all([
      this.repo.empresa(empresa),
      this.estadias(empresa, hoy),
      this.repo.eventos(empresa, hoy),
      this.repo.notasDelDia(empresa, hoy),
    ]);
    return { empresa: nombre, hoy, estadias, eventos, notas };
  }

  private async dePendientes(empresa: number): Promise<string> {
    const hoy = hoyEnChile();
    const [estadias, vivas, comprobantes, chats, correos] = await Promise.all([
      this.estadias(empresa, hoy),
      this.repo.vivas(empresa, hoy),
      this.repo.comprobantes(empresa),
      this.repo.chats(empresa),
      this.conector.usaAloha(empresa)
        ? this.correos.leer(empresa)
        : Promise.resolve([]),
    ]);
    const notas = await this.repo.compromisos(
      empresa,
      vivas.map((q) => q.id),
    );
    return avisoDePendientes({
      hoy,
      estadias,
      vivas,
      notas,
      comprobantes,
      chats: chats.map((c) => ({
        nombre: c.nombre,
        que: enUnaLinea(c.que, 100),
      })),
      correos,
    });
  }

  // ---- Lo que sale ----

  private abierta(c: ConfigDeAvisos): boolean {
    return (
      !!c.escribio_en && Date.now() - Date.parse(c.escribio_en) < VENTANA_MS
    );
  }

  private async mandar(c: ConfigDeAvisos, s: Sale): Promise<string> {
    const canal = await this.repo.canal(c.company_id, c.canal_id);
    if (!canal) throw new ErrorDeMeta('El WhatsApp no está conectado.');
    const llave = this.salida.llaveDe(canal);
    const plantilla = () =>
      this.meta.enviarPlantilla(
        llave,
        canal.id_externo,
        c.telefono,
        s.plantilla.nombre,
        s.plantilla.datos.map((d) => enUnaLinea(d)),
      );
    if (!this.abierta(c)) return plantilla();
    try {
      return await this.meta.enviarWhatsapp(
        llave,
        canal.id_externo,
        c.telefono,
        s.texto,
      );
    } catch (error) {
      if (error instanceof ErrorDeMeta && error.codigo === FUERA_DE_PLAZO)
        return plantilla();
      throw error;
    }
  }

  /** Una vez por clave. Si falla queda anotado y se ve en la pantalla: no
   *  se repite solo, porque Meta puede haberlo entregado igual. */
  private async unaVez(
    c: ConfigDeAvisos,
    clave: string,
    armar: () => Promise<Sale[]>,
  ): Promise<string | null> {
    if (!(await this.repo.apartar(c.company_id, clave))) return null;
    try {
      let id = '';
      for (const s of await armar()) {
        id = await this.mandar(c, s);
        // La plantilla ya dice que hay aviso: una basta.
        if (!this.abierta(c)) break;
      }
      await this.repo.anotar(c.company_id, clave, { id_externo: id });
      return null;
    } catch (error) {
      const motivo =
        error instanceof ErrorDeMeta
          ? error.message
          : 'No se pudo armar el aviso.';
      this.logger.warn(`aviso ${clave}: ${mensajeDe(error)}`);
      await this.repo.anotar(c.company_id, clave, { error: motivo });
      return motivo;
    }
  }

  private async diarios(
    c: ConfigDeAvisos,
    cual: 'todo' | 'pendientes' = 'todo',
  ): Promise<Sale[]> {
    const e = c.company_id;
    const d = await this.delDia(e);
    const plantilla = {
      nombre: PLANTILLAS.dia,
      datos: [fechaLarga(d.hoy), resumenDelDia(d)],
    };
    const sale: Sale[] = [];
    if (cual === 'todo' && c.dia)
      sale.push({ texto: avisoDelDia(d), plantilla });
    if (c.pendientes) {
      // Cerrada solo sale la plantilla: no se gasta en leer los correos.
      const texto = this.abierta(c) ? await this.dePendientes(e) : '';
      sale.push({ texto, plantilla });
    }
    return sale;
  }

  /** «Mandar ahora», para probar que llega. */
  async mandarAhora(user: User) {
    const c = await this.repo.de(user.company_id);
    if (!c?.activo)
      throw new BadRequestException('Enciende los avisos primero.');
    const motivo = await this.unaVez(c, `a-mano:${Date.now()}`, () =>
      this.diarios(c),
    );
    if (motivo) throw new BadRequestException(motivo);
    return this.ver(user);
  }

  // ---- El reloj ----

  async revisar(ahora = new Date()): Promise<void> {
    for (const c of await this.repo.encendidas()) {
      try {
        await this.revisarUna(c, ahora);
      } catch (error) {
        this.logger.warn(
          `avisos de la empresa ${c.company_id}: ${mensajeDe(error)}`,
        );
      }
    }
  }

  /** Queda una hora de ventana, o es de noche y se cierra antes del próximo. */
  private porCerrarse(c: ConfigDeAvisos, ahora: Date): boolean {
    const queda =
      Date.parse(c.escribio_en ?? '') + VENTANA_MS - ahora.getTime();
    if (!(queda > 0)) return false;
    const hora = horaEnChile(ahora);
    // A la hora del aviso no: ese ya pide el «ok».
    if (hora <= c.hora || hora > ULTIMA_HORA) return false;
    const faltan = (24 - hora + c.hora) * UNA_HORA;
    return queda <= UNA_HORA || (hora === ULTIMA_HORA && queda < faltan);
  }

  private async revisarUna(c: ConfigDeAvisos, ahora: Date): Promise<void> {
    const diario = c.dia || c.pendientes;
    if (diario && horaEnChile(ahora) === c.hora)
      await this.unaVez(c, `dia:${hoyEnChile(ahora)}`, async () => [
        ...(await this.diarios(c)),
        // Sin ventana no sale: la plantilla corta antes.
        { texto: PIDE_UN_OK, plantilla: SIN_PLANTILLA },
      ]);
    if (diario && this.porCerrarse(c, ahora))
      await this.unaVez(c, `cierra:${c.escribio_en}`, () =>
        Promise.resolve([{ texto: POR_CERRARSE, plantilla: SIN_PLANTILLA }]),
      );
    if (!c.chats) return;
    // Solo los recién pasados: al encenderlo no manda los de ayer.
    const desde = new Date(ahora.getTime() - UNA_HORA).toISOString();
    for (const chat of await this.repo.chats(c.company_id, desde))
      await this.unaVez(c, `chat:${chat.id}:${chat.desde}`, () =>
        Promise.resolve([this.delChat(chat)]),
      );
  }

  private delChat(chat: ChatQueEspera): Sale {
    const que = enUnaLinea(chat.que, 300);
    return {
      texto: avisoDeChat({ ...chat, que }),
      plantilla: { nombre: PLANTILLAS.chat, datos: [chat.nombre, que] },
    };
  }

  // ---- Lo que contesta ese teléfono ----

  /** El teléfono del equipo no es un cliente: su mensaje no entra a la
   *  bandeja ni lo contesta BelIA. Verdadero si era él. */
  async esElEquipo(canal: Canal, m: MensajeQueLlega): Promise<boolean> {
    if (canal.tipo !== 'whatsapp') return false;
    const c = await this.repo.de(canal.company_id);
    if (!c?.activo || c.canal_id !== canal.id || c.telefono !== m.contacto)
      return false;
    if (m.sentido === 'entra') {
      await this.repo.escribio(c.company_id, m.enviadoEn);
      const cual = queAvisoPide(m.texto);
      // Aparte: Meta espera la respuesta en 5 segundos.
      if (cual)
        void this.unaVez(
          { ...c, escribio_en: m.enviadoEn },
          `toque:${m.id}`,
          () => this.diarios({ ...c, escribio_en: m.enviadoEn }, cual),
        ).catch((error: unknown) =>
          this.logger.warn(`aviso pedido: ${mensajeDe(error)}`),
        );
    }
    return true;
  }

  noLlego(canal: Canal, id: string, motivo: string): Promise<void> {
    return this.repo.noLlego(canal.company_id, id, motivo);
  }
}
