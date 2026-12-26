import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { AlohaClient } from 'src/aloha/aloha.client';
import { ConectorDeAlohaService } from 'src/aloha/conector/conector.service';
import {
  detallesDeReservas,
  type DetalleDeReserva,
} from 'src/aloha/conector/en-la-casa';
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
import type { AvisosDto, TelefonoDeAvisosDto } from './avisos.dto';
import {
  AvisosRepository,
  marcaDe,
  type ChatQueEspera,
  type ConfigDeAvisos,
  type Destino,
} from './avisos.repository';
import {
  avisoDelRestaurante,
  diaSiguiente,
  enLaCasa,
  tinajasDeHoy,
} from './en-la-casa';
import { PorResolver } from './por-resolver.service';
import {
  avisoDeChat,
  avisoDeContingencias,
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

/** Con más, cada aviso son muchos mensajes. */
const TOPE_DE_OTROS = 5;

/** Para no despertar a nadie. */
const ULTIMA_HORA = 20;

interface Sale {
  texto: string;
  plantilla: { nombre: string; datos: string[] };
}

/** Los que se arman para una hora del día. «chats» sale al momento. */
type Cual = 'dia' | 'contingencias' | 'pendientes' | 'restaurante';
const DE_LA_MANANA: Cual[] = ['dia', 'contingencias', 'pendientes'];
/** Los mismos pendientes, puestos al día, junto al del restaurante (§59). */
const DE_LA_TARDE: Cual[] = ['restaurante', 'contingencias', 'pendientes'];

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
    private readonly correos: PorResolver,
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
    const [c, ultimo, canales, otros] = await Promise.all([
      this.repo.de(user.company_id),
      this.repo.ultimo(user.company_id),
      this.canales(user),
      this.repo.otros(user.company_id),
    ]);
    const fallas = await Promise.all(
      otros.map((o) => this.repo.ultimo(user.company_id, o)),
    );
    return {
      canales: canales.map(({ id, nombre }) => ({ id, nombre })),
      canal_id: c?.canal_id ?? canales[0]?.id ?? null,
      telefono: c?.telefono ?? '',
      hora: c?.hora ?? 8,
      activo: c?.activo ?? false,
      dia: c?.dia ?? true,
      pendientes: c?.pendientes ?? true,
      chats: c?.chats ?? true,
      restaurante: c?.restaurante ?? true,
      contingencias: c?.contingencias ?? true,
      hora_restaurante: c?.hora_restaurante ?? 18,
      /** Puede recibir el texto entero ahora, sin plantilla. */
      abierta: !!c && this.abierta(c),
      ultimo,
      otros: otros.map((o, i) => ({
        id: o.id,
        nombre: o.nombre,
        telefono: o.telefono,
        abierta: this.abierta(o),
        ultimo: fallas[i],
      })),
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
        'Ese es el mismo número desde el que escribe Bela: elige otro.',
      );
    const [antes, otros] = await Promise.all([
      this.repo.de(user.company_id),
      this.repo.otros(user.company_id),
    ]);
    if (otros.some((o) => o.telefono === telefono))
      throw new BadRequestException('Ese teléfono ya los recibe.');
    await this.repo.guardar(user.company_id, {
      ...dto,
      telefono,
      // Otro teléfono u otro canal: la ventana era de la conversación de antes.
      ...(antes &&
      (antes.telefono !== telefono || antes.canal_id !== dto.canal_id)
        ? { escribio_en: null }
        : {}),
    });
    if (antes && antes.canal_id !== dto.canal_id)
      await this.repo.cerrarOtros(user.company_id);
    return this.ver(user);
  }

  /** Otra persona que también los recibe (§81). */
  async agregar(user: User, dto: TelefonoDeAvisosDto) {
    const e = user.company_id;
    const telefono = dto.telefono.replace(/\D/g, '');
    if (!/^\d{8,15}$/.test(telefono))
      throw new BadRequestException('Revisa el teléfono.');
    const [c, otros, canales] = await Promise.all([
      this.repo.de(e),
      this.repo.otros(e),
      this.canales(user),
    ]);
    if (!c)
      throw new BadRequestException('Escribe primero el teléfono principal.');
    if ([c, ...otros].some((o) => o.telefono === telefono))
      throw new BadRequestException('Ese teléfono ya los recibe.');
    if (canales.some((k) => k.nombre.replace(/\D/g, '').includes(telefono)))
      throw new BadRequestException(
        'Ese es un número desde el que escribe Bela: elige otro.',
      );
    if (otros.length >= TOPE_DE_OTROS)
      throw new BadRequestException(
        `Son hasta ${String(TOPE_DE_OTROS)} además del principal.`,
      );
    await this.repo.agregarOtro(e, { nombre: dto.nombre.trim(), telefono });
    return this.ver(user);
  }

  async quitar(user: User, id: number) {
    await this.repo.quitarOtro(user.company_id, id);
    return this.ver(user);
  }

  // ---- Los textos ----

  /** Todos, como saldrían ahora. No manda nada. */
  async muestra(user: User) {
    const e = user.company_id;
    const [dia, restaurante, porResolver, chats] = await Promise.all([
      this.delDia(e),
      this.delRestaurante(e),
      this.porResolver(e),
      this.repo.chats(e),
    ]);
    const c = await this.repo.de(e);
    return {
      dia: avisoDelDia(dia),
      restaurante,
      contingencias: avisoDeContingencias({ hoy: dia.hoy, ...porResolver }),
      pendientes: await this.dePendientes(
        e,
        porResolver,
        c?.contingencias ?? true,
      ),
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
    const detalles =
      estadias && (await this.detalles(empresa, enLaCasa(estadias, hoy)));
    return {
      empresa: nombre,
      hoy,
      estadias,
      eventos,
      notas,
      tinajas: tinajasDeHoy(estadias, detalles, eventos, hoy),
    };
  }

  /** La tarifa, la nota y los cargos. Nulo si Aloha no los entregó. */
  private async detalles(
    empresa: number,
    estadias: Estadia[],
  ): Promise<DetalleDeReserva[] | null> {
    const ids = estadias.flatMap((e) => e.reserva_id ?? []);
    if (!ids.length) return [];
    try {
      return await this.conector.conAloha(empresa, (llamar) =>
        detallesDeReservas(llamar, ids),
      );
    } catch (error) {
      this.logger.warn(`avisos sin las tarifas de Aloha: ${mensajeDe(error)}`);
      return null;
    }
  }

  /** Lo de mañana: se manda en la tarde para que alcancen a preparar. */
  private async delRestaurante(empresa: number): Promise<string> {
    const hoy = hoyEnChile();
    const dia = diaSiguiente(hoy);
    const [estadias, eventos] = await Promise.all([
      this.estadias(empresa, hoy),
      this.repo.eventos(empresa, dia),
    ]);
    const detalles =
      estadias && (await this.detalles(empresa, enLaCasa(estadias, dia)));
    return avisoDelRestaurante({ dia, estadias, detalles, eventos });
  }

  private async porResolver(empresa: number) {
    return this.correos.leer(
      empresa,
      await this.repo.chats(empresa),
      this.conector.usaAloha(empresa),
    );
  }

  private async dePendientes(
    empresa: number,
    r: Awaited<ReturnType<AvisosService['porResolver']>>,
    /** Las contingencias van en su aviso: aquí no se repiten. */
    aparte: boolean,
    hora?: number,
  ): Promise<string> {
    const hoy = hoyEnChile();
    const [estadias, vivas, comprobantes] = await Promise.all([
      this.estadias(empresa, hoy),
      this.repo.vivas(empresa, hoy),
      this.repo.comprobantes(empresa),
    ]);
    const queda = (x: { contingencia: unknown }) => !aparte || !x.contingencia;
    const notas = await this.repo.compromisos(
      empresa,
      vivas.map((q) => q.id),
    );
    return avisoDePendientes({
      hoy,
      hora,
      estadias,
      vivas,
      notas,
      comprobantes,
      chats: r.chats
        .filter(queda)
        .map((c) => ({ ...c, que: enUnaLinea(c.que, 100) })),
      correos: r.correos && r.correos.filter(queda),
    });
  }

  // ---- Lo que sale ----

  /** El principal y los demás: cada uno con sus propias 24 horas. */
  private async destinos(c: ConfigDeAvisos): Promise<Destino[]> {
    const otros = await this.repo.otros(c.company_id);
    return [
      c,
      ...otros.map((otro) => ({
        ...c,
        telefono: otro.telefono,
        escribio_en: otro.escribio_en,
        otro,
      })),
    ];
  }

  /** Los textos se arman una vez para todos: leer los correos cuesta. */
  private unaSolaVez(
    armar: (d: Destino) => Promise<Sale[]>,
  ): (d: Destino) => Promise<Sale[]> {
    const listos = new Map<boolean, Promise<Sale[]>>();
    return (d) => {
      const abierta = this.abierta(d);
      const ya = listos.get(abierta) ?? armar(d);
      listos.set(abierta, ya);
      return ya;
    };
  }

  private abierta(c: Pick<ConfigDeAvisos, 'escribio_en'>): boolean {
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
    c: Destino,
    que: string,
    armar: () => Promise<Sale[]>,
  ): Promise<string | null> {
    const clave = que + marcaDe(c.otro);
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

  /** Los encendidos de esos. `pedido`: lo escribieron desde el teléfono, y
   *  sin contingencias se contesta igual que no hay. */
  private async armar(
    c: ConfigDeAvisos,
    cuales: Cual[],
    pedido = false,
    /** La del aviso de la tarde, para su título. */
    hora?: number,
  ): Promise<Sale[]> {
    const e = c.company_id;
    const van = cuales.filter((x) => c[x]);
    if (!van.length) return [];
    const d = await this.delDia(e);
    const plantilla = {
      nombre: PLANTILLAS.dia,
      datos: [fechaLarga(d.hoy), resumenDelDia(d)],
    };
    // Cerrada solo sale la plantilla: no se gasta en leer los correos.
    if (!this.abierta(c)) return [{ texto: '', plantilla }];
    const r =
      van.includes('contingencias') || van.includes('pendientes')
        ? await this.porResolver(e)
        : null;
    const sale: Sale[] = [];
    for (const cual of van) {
      if (cual === 'dia') sale.push({ texto: avisoDelDia(d), plantilla });
      if (cual === 'restaurante')
        sale.push({ texto: await this.delRestaurante(e), plantilla });
      if (!r) continue;
      const hay = [...r.chats, ...(r.correos ?? [])].some(
        (x) => x.contingencia,
      );
      if (cual === 'contingencias' && (hay || pedido))
        sale.push({
          texto: avisoDeContingencias({ hoy: d.hoy, hora, ...r }),
          plantilla,
        });
      if (cual === 'pendientes')
        sale.push({
          texto: await this.dePendientes(e, r, c.contingencias, hora),
          plantilla,
        });
    }
    return sale;
  }

  /** «Mandar ahora», para probar que llega. */
  async mandarAhora(user: User) {
    const c = await this.repo.de(user.company_id);
    if (!c?.activo)
      throw new BadRequestException('Enciende los avisos primero.');
    const textos = this.unaSolaVez((d) =>
      this.armar(d, [...DE_LA_MANANA, 'restaurante']),
    );
    const clave = `a-mano:${Date.now()}`;
    const fallas: string[] = [];
    for (const d of await this.destinos(c)) {
      const motivo = await this.unaVez(d, clave, () => textos(d));
      if (motivo) fallas.push(d.otro ? `${d.otro.nombre}: ${motivo}` : motivo);
    }
    if (fallas.length) throw new BadRequestException(fallas.join(' '));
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
    const destinos = await this.destinos(c);
    const manana = c.dia || c.pendientes || c.contingencias;
    const deLaManana = this.unaSolaVez((d) => this.armar(d, DE_LA_MANANA));
    const tarde = c.restaurante || c.pendientes || c.contingencias;
    const deLaTarde = this.unaSolaVez((d) =>
      this.armar(d, DE_LA_TARDE, false, c.hora_restaurante),
    );
    for (const d of destinos) {
      if (manana && horaEnChile(ahora) === c.hora)
        await this.unaVez(d, `dia:${hoyEnChile(ahora)}`, async () => [
          ...(await deLaManana(d)),
          // Sin ventana no sale: la plantilla corta antes.
          { texto: PIDE_UN_OK, plantilla: SIN_PLANTILLA },
        ]);
      if (tarde && horaEnChile(ahora) === c.hora_restaurante)
        await this.unaVez(d, `tarde:${hoyEnChile(ahora)}`, () => deLaTarde(d));
      if ((manana || c.restaurante) && this.porCerrarse(d, ahora))
        await this.unaVez(d, `cierra:${d.escribio_en}`, () =>
          Promise.resolve([{ texto: POR_CERRARSE, plantilla: SIN_PLANTILLA }]),
        );
    }
    if (!c.chats) return;
    // Solo los recién pasados: al encenderlo no manda los de ayer.
    const desde = new Date(ahora.getTime() - UNA_HORA).toISOString();
    for (const chat of await this.repo.chats(c.company_id, desde))
      for (const d of destinos)
        await this.unaVez(d, `chat:${chat.id}:${chat.desde}`, () =>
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
    const config = await this.repo.de(canal.company_id);
    if (!config?.activo || config.canal_id !== canal.id) return false;
    const c = (await this.destinos(config)).find(
      (d) => d.telefono === m.contacto,
    );
    if (!c) return false;
    if (m.sentido === 'entra') {
      await this.repo.escribio(c.company_id, m.enviadoEn, c.otro?.id);
      const cual = queAvisoPide(m.texto);
      // Aparte: Meta espera la respuesta en 5 segundos.
      if (cual)
        void this.unaVez(
          { ...c, escribio_en: m.enviadoEn },
          `toque:${m.id}`,
          () =>
            this.armar(
              { ...c, escribio_en: m.enviadoEn },
              cual === 'todo' ? DE_LA_MANANA : [cual],
              true,
            ),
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
