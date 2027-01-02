import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PinoLogger } from 'nestjs-pino';
import { cifrar } from 'src/aloha/conector/cifrado';
import { tieneDerecho } from 'src/auth/derechos';
import { PermisosService } from 'src/auth/permisos.service';
import { mensajeDe } from 'src/logging/mensaje-de-error';
import type { User } from 'src/users/entities/user.entity';
import { ArchivosDelChat } from './archivos.service';
import { AvisosService } from './avisos/avisos.service';
import { ClienteDelChat } from './cliente-del-chat.service';
import { cambiosDelCanal } from './configurar-canal';
import type { ConfigurarCanalDto, ResponderDto } from './conversaciones.dto';
import {
  ConversacionesRepository,
  type Canal,
  type Conversacion,
  type Filtro,
} from './conversaciones.repository';
import { CotizacionesDelChatService } from './cotizaciones/cotizaciones-del-chat.service';
import {
  activarLosAvisos,
  CAMBIO_OTRO_SISTEMA,
  cuentasDe,
  esperaElPrimerMensaje,
  SOLO_EN_EL_TELEFONO,
} from './meta/activar-avisos';
import { AnunciosSueltos } from './meta/anuncio';
import {
  mensajesDelAviso,
  paraLaPantalla,
  verificarFirmaMeta,
  type MensajeQueLlega,
} from './meta/entrada';
import {
  ErrorDeMeta,
  explicarErrorDeMeta,
  MetaClient,
} from './meta/meta.client';
import {
  fallosDeWhatsapp,
  telefonoDelChat,
  type FalloDeWhatsapp,
} from './meta/whatsapp';
import type { MotivoDeCierre } from './motivos';
import { NombreDelContacto } from './nombre-del-contacto';
import { conLaMarca, quePide } from './para-el-equipo';
import { prometeQueOtroResponde } from './promete';
import { Recibos } from './recibos';
import { avisoDeReserva } from './reservas/avisos';
import { PagoDeLaReservaService } from './reservas/pago-de-la-reserva.service';
import { ReservasDelChatService } from './reservas/reservas-del-chat.service';
import { RespuestasAutomaticas } from './respuestas-automaticas';
import { RespuestasGuardadas } from './respuestas-guardadas.service';
import { SalidaDelChat } from './salida.service';
import { esSimulado } from './simulado';
import { AtiendeSolaService } from './sola/atiende-sola.service';
import { atiendeBelia, puedeDejarselo } from './sola/quien-atiende';
import { SugerenciasService } from './sugerencias/sugerencias.service';

/** Pasado esto sin escribir, ya no está respondiendo. */
export const ESCRIBIENDO_MS = 12_000;

const TOPE_PARA_POSPONER_MS = 90 * 86_400_000;

/**
 * CONVERSACIONES (doc 28): los mensajes de Messenger, Instagram y WhatsApp.
 * Los responde una persona, o BelIA según cada canal (§31).
 * Variables del motor (las pone Felipe en Railway):
 *  - `META_APP_SECRET`: firma los avisos y cifra las llaves guardadas.
 *  - `META_VERIFY_TOKEN`: la palabra con que Meta comprueba la dirección.
 *  - `META_APP_ID`: para reconocer el eco de lo que mandó Eventia.
 */
@Injectable()
export class ConversacionesService {
  constructor(
    private readonly config: ConfigService,
    private readonly repo: ConversacionesRepository,
    private readonly meta: MetaClient,
    private readonly permisos: PermisosService,
    private readonly archivos: ArchivosDelChat,
    private readonly clienteDelChat: ClienteDelChat,
    private readonly logger: PinoLogger,
    private readonly sugerencias: SugerenciasService,
    private readonly reservas: ReservasDelChatService,
    private readonly pagos: PagoDeLaReservaService,
    private readonly sola: AtiendeSolaService,
    private readonly salida: SalidaDelChat,
    private readonly cotizaciones: CotizacionesDelChatService,
    private readonly guardadas: RespuestasGuardadas,
    private readonly avisos: AvisosService,
  ) {
    this.logger.setContext(ConversacionesService.name);
    this.nombres = new NombreDelContacto(repo, meta, salida);
    this.automaticas = new RespuestasAutomaticas(repo, meta, salida);
    this.recibos = new Recibos(repo, logger, avisos);
    this.sola.conectar(
      async (canal, chat, texto, pdf) =>
        (await this.salida.salir(canal, chat, texto, null, pdf)) === null,
    );
  }

  private readonly anuncios = new AnunciosSueltos();
  private readonly nombres: NombreDelContacto;
  private readonly automaticas: RespuestasAutomaticas;
  private readonly recibos: Recibos;

  private variable(nombre: string): string {
    return (this.config.get<string>(nombre) ?? '').trim();
  }

  private get secreto(): string {
    return this.variable('META_APP_SECRET');
  }

  // ---- La puerta de Meta ----

  /** La comprobación de la dirección: devuelve el desafío, o nada. */
  comprobar(modo?: string, palabra?: string, desafio?: string): string | null {
    const esperada = this.variable('META_VERIFY_TOKEN');
    return esperada && modo === 'subscribe' && palabra === esperada && desafio
      ? desafio
      : null;
  }

  /** Un aviso de Meta. Si la base falla, el error sube: Meta reintenta, y
   *  lo que ya se guardó no se repite. */
  async recibir(
    crudo: Buffer,
    firma: string | undefined,
  ): Promise<'recibido' | 'apagado' | 'firma_invalida'> {
    if (!this.secreto) return 'apagado';
    if (!verificarFirmaMeta(this.secreto, crudo, firma)) {
      this.logger.warn('aviso de Meta con firma inválida: no se guarda');
      return 'firma_invalida';
    }
    let cuerpo: unknown;
    try {
      cuerpo = JSON.parse(crudo.toString('utf8'));
    } catch {
      return 'recibido';
    }
    for (const mensaje of this.anuncios.poner(cuerpo, mensajesDelAviso(cuerpo)))
      await this.guardarLoQueLlega(mensaje);
    for (const fallo of fallosDeWhatsapp(cuerpo)) await this.noLlego(fallo);
    void this.recibos.alLlegar(cuerpo);
    return 'recibido';
  }

  private async noLlego(f: FalloDeWhatsapp): Promise<void> {
    const canal = await this.repo.canalDe('whatsapp', f.cuenta);
    if (!canal?.activo) return;
    const motivo = explicarErrorDeMeta(f.codigo ?? undefined);
    await this.repo.noLlego(canal, f.id, motivo);
    await this.avisos.noLlego(canal, f.id, motivo);
  }

  private async guardarLoQueLlega(m: MensajeQueLlega): Promise<void> {
    // El eco de lo que mandó Eventia: ya está guardado, con su autor.
    const propia = this.variable('META_APP_ID');
    if (m.sentido === 'sale' && propia && m.app === propia) return;

    const canal = await this.repo.canalDe(m.canal, m.cuenta);
    if (!canal?.activo) {
      this.logger.warn(`mensaje de ${m.canal} para una cuenta sin conectar`);
      return;
    }
    if (await this.avisos.esElEquipo(canal, m)) return;
    if (esperaElPrimerMensaje(canal.ultimo_error))
      await this.repo.cambiarCanal(canal.id, canal.company_id, {
        ultimo_error: null,
      });
    if (m.borrado) {
      const rutas = await this.repo.borrar(canal, m);
      if (rutas.length) await this.archivos.borrar(canal.company_id, rutas);
      return;
    }

    // Si el original es de antes de conectar, se guarda como llega.
    if (m.editado && (await this.repo.corregir(canal, m))) return;

    if (await this.automaticas.esDeNadie(canal, m)) return;
    if (await this.recibos.completar(canal, m)) return;
    const r = await this.repo.recibir(canal, m);
    // Alguien del equipo contestó desde el teléfono.
    if (r.nuevo && m.sentido === 'sale' && !prometeQueOtroResponde(m.texto))
      await this.repo.cambiar(r.conversacion_id, canal.company_id, {
        espera_equipo_en: null,
      });
    // El nombre se pide aparte: Meta espera la respuesta en 5 segundos.
    if (r.nuevo && r.sin_nombre)
      void this.nombres.poner(canal, r.conversacion_id, m.contacto, m.nombre);
    if (r.nuevo && m.adjuntos.length)
      void this.copiarArchivos(canal, r.conversacion_id);
    if (r.nuevo && m.sentido === 'entra') {
      void this.sola.alLlegar(canal.company_id, r.conversacion_id);
      this.automaticas.alLlegar(canal, r.conversacion_id, m.contacto);
    }
  }

  /** Los archivos también se copian aparte. Si algo falla, se vuelve a
   *  intentar al abrir el chat. */
  private async copiarArchivos(canal: Canal, id: number): Promise<void> {
    try {
      await this.archivos.copiar(
        canal.company_id,
        id,
        await this.repo.mensajes(id, canal.company_id),
        this.llaveDeArchivos(canal),
      );
    } catch (error) {
      this.logger.warn(
        `sin copiar los archivos del chat ${id}: ${(error as Error).message}`,
      );
    }
  }

  /** Los archivos de WhatsApp se bajan con la llave; los demás, sin ella. */
  private llaveDeArchivos(canal: Canal): string | undefined {
    return canal.tipo === 'whatsapp' && canal.llave_cifrada
      ? this.salida.llaveDe(canal)
      : undefined;
  }

  // ---- La bandeja ----

  async bandeja(
    user: User,
    { espera, ...o }: Omit<Filtro, 'persona' | 'asi'> & { espera?: 'equipo' },
  ) {
    const canales = await this.canales(user);
    const ids = canales.map((c) => c.id);
    const { asi, de, paraElEquipo, deBelia } = quePide(canales, espera, o.de);
    const [lista, esperan, suyos] = await Promise.all([
      this.repo.lista(user.company_id, ids, {
        ...o,
        de,
        asi,
        persona: user.id,
      }),
      this.repo.cuantas(user.company_id, ids, paraElEquipo),
      this.repo.cuantas(user.company_id, ids, deBelia),
    ]);
    return {
      conversaciones: await this.avisos.conMotivo(
        user.company_id,
        conLaMarca(canales, lista),
      ),
      para_el_equipo: esperan,
      de_belia: suyos,
      canales,
    };
  }

  /** Quienes pueden tener un chat a cargo, para filtrar por persona. */
  async equipoDeLaBandeja(user: User) {
    const canales = await this.canalesDe(user);
    return this.permisos.quienesVenAlguno(user.company_id, canales);
  }

  /** El número del menú: el mismo de «Por atender». */
  async porAtender(user: User) {
    const suyos = await this.canalesDe(user);
    const ids = suyos.map((c) => c.id);
    const asi = quePide(suyos).paraElEquipo;
    return { por_atender: await this.repo.cuantas(user.company_id, ids, asi) };
  }

  async chat(id: number, user: User) {
    const { conversacion, canal } = await this.exigir(id, user);
    const [mensajes, notas, cierre, reserva, cotizacion] = await Promise.all([
      this.repo.mensajes(id, user.company_id),
      this.repo.notas(id, user.company_id),
      conversacion.estado === 'cerrada'
        ? this.repo.ultimoCierre(id, user.company_id)
        : null,
      this.reservas.delChat(user.company_id, id),
      this.cotizaciones.delChat(user, id),
    ]);
    if (mensajes.some((m) => m.adjuntos.length))
      void this.copiarArchivos(canal, id);
    if (reserva) void this.pagos.mirar(user.company_id, id);
    void this.nombres.alAbrir(canal, conversacion);
    void this.automaticas.alAbrir(canal, conversacion);
    const [c] = await this.avisos.conMotivo(
      user.company_id,
      conLaMarca([canal], [conversacion]),
    );
    // Si el motor se reinició a medio turno, lo retoma.
    if (atiendeBelia(canal, conversacion))
      void this.sola.turno(user.company_id, id);
    return {
      conversacion: c,
      mensajes: mensajes.map((m) => ({
        ...m,
        adjuntos: m.adjuntos.map(paraLaPantalla),
      })),
      notas,
      cierre,
      reserva: reserva && {
        ...reserva,
        se_puede: reserva.se_puede || esSimulado(canal),
      },
      cotizacion,
      escribe: this.quienEscribe(conversacion, user),
      atiende_belia: c.atiende_belia,
      se_puede_dejar: puedeDejarselo(canal, user.role),
    };
  }

  /** Otra persona del equipo que está respondiendo ahora mismo. */
  private quienEscribe(c: Conversacion, user: User): string | null {
    const reciente =
      c.escribe_en &&
      Date.now() - new Date(c.escribe_en).getTime() < ESCRIBIENDO_MS;
    return reciente && c.escribe_id !== user.id
      ? (c.escribe_nombre ?? 'Otra persona')
      : null;
  }

  async escribiendo(id: number, user: User) {
    await this.exigir(id, user);
    await this.repo.cambiar(id, user.company_id, {
      escribe_id: user.id,
      escribe_nombre: user.full_name,
      escribe_en: new Date().toISOString(),
    });
    return { ok: true };
  }

  /** El enlace de un archivo: la copia del depósito, por unos minutos. */
  async archivo(id: number, user: User, mensajeId: number, cual: number) {
    const chat = await this.exigir(id, user);
    const mensajes = await this.repo.mensajes(id, user.company_id);
    const m = mensajes.find((x) => x.id === mensajeId);
    const adjunto = await this.salida.correo.conCopia(chat, m, cual);
    const url =
      adjunto && (await this.archivos.enlace(user.company_id, adjunto));
    if (!url) throw new NotFoundException('Ese archivo ya no está.');
    return { url };
  }

  // ---- El cliente (doc 28 §16) ----

  async cliente(id: number, user: User) {
    const { conversacion, canal } = await this.exigir(id, user);
    const canales = await this.canalesDe(user);
    return this.clienteDelChat.ficha(
      user,
      conversacion,
      canales.map((c) => c.id),
      telefonoDelChat(conversacion, canal.tipo),
    );
  }

  async cabanasDelCliente(id: number, user: User) {
    const { conversacion: c, canal } = await this.exigir(id, user);
    const telefono = telefonoDelChat(c, canal.tipo);
    return this.clienteDelChat.cabanas(user, c, telefono);
  }

  async enlazarCliente(id: number, user: User, cliente: string | null) {
    await this.exigir(id, user);
    return this.clienteDelChat.enlazar(user, id, cliente);
  }

  // ---- A cargo y notas (doc 28 §15) ----

  /** A quiénes se les puede dejar este chat: los que ven su canal. */
  async equipo(id: number, user: User) {
    const { canal } = await this.exigir(id, user);
    const equipo = await this.permisos.quienesVenElCanal(
      user.company_id,
      canal,
    );
    return equipo.map(({ id, nombre }) => ({ id, nombre }));
  }

  async asignar(id: number, user: User, persona: string | null) {
    const quien =
      persona === null
        ? null
        : (await this.equipo(id, user)).find((p) => p.id === persona);
    if (quien === undefined)
      throw new BadRequestException('Esa persona no ve este canal.');
    const { conversacion } = await this.exigir(id, user);
    await this.repo.cambiar(id, user.company_id, {
      asignada_a: quien?.id ?? null,
      asignada_nombre: quien?.nombre ?? null,
      vuelve_a: null,
      // Derivado a otra persona: queda marcado hasta que alguien conteste.
      ...(quien && quien.id !== user.id && conversacion.estado !== 'cerrada'
        ? { espera_equipo_en: new Date().toISOString() }
        : {}),
      // Con alguien a cargo, BelIA deja de contestar.
      ...(quien && conversacion.estado !== 'cerrada'
        ? { estado: 'persona' as const }
        : {}),
    });
    return { ok: true };
  }

  async anotar(id: number, user: User, escrito: string) {
    const texto = escrito.trim();
    if (!texto) throw new BadRequestException('Escribe la nota.');
    await this.exigir(id, user);
    await this.repo.anotar(id, user.company_id, texto, {
      id: user.id,
      nombre: user.full_name,
    });
    return { ok: true };
  }

  /** Los canales que esta persona puede ver (doc 28 §14). */
  private async canalesDe(user: User): Promise<Canal[]> {
    return this.permisos.canalesQueVe(
      user,
      await this.repo.canales(user.company_id),
    );
  }

  /** El chat y su canal, si esa persona lo ve. Lo pide toda puerta. */
  async exigir(
    id: number,
    user: User,
  ): Promise<{ conversacion: Conversacion; canal: Canal }> {
    const [conversacion, canales] = await Promise.all([
      this.repo.una(id, user.company_id),
      this.canalesDe(user),
    ]);
    const canal = canales.find((c) => c.id === conversacion?.canal_id);
    if (!conversacion || !canal)
      throw new NotFoundException('Esa conversación no existe.');
    return { conversacion, canal };
  }

  async leida(id: number, user: User) {
    await this.exigir(id, user);
    await this.repo.cambiar(id, user.company_id, { sin_leer: 0 });
    return { ok: true };
  }

  async cambiarEstado(
    id: number,
    user: User,
    estado: 'persona' | 'belia' | 'cerrada',
    motivo?: MotivoDeCierre,
  ) {
    const { conversacion, canal } = await this.exigir(id, user);
    if (estado === 'belia' && !puedeDejarselo(canal, user.role))
      throw new BadRequestException(
        'En este canal Bela no contesta sola. Se cambia en Canales.',
      );
    if (estado === 'cerrada') {
      if (!motivo) throw new BadRequestException('Elige por qué se cierra.');
      // Dos personas lo cierran a la vez: cuenta una.
      if (conversacion.estado === 'cerrada') return { ok: true };
      await this.repo.anotarCierre(id, user.company_id, motivo, {
        id: user.id,
        nombre: user.full_name,
      });
    }
    await this.repo.cambiar(id, user.company_id, {
      estado,
      pospuesta_hasta: null,
      vuelve_a: null,
      ...(estado === 'persona' ? {} : { espera_equipo_en: null }),
      ...(estado === 'cerrada' ? { sin_leer: 0 } : {}),
      ...(estado === 'belia'
        ? { asignada_a: null, asignada_nombre: null }
        : {}),
    });
    if (estado === 'belia') void this.sola.turno(user.company_id, id);
    // «Lo tomo yo»: además queda a su cargo, si no había nadie.
    if (estado === 'persona' && conversacion.estado !== 'cerrada')
      await this.repo.tomarSiEstaLibre(id, user.company_id, {
        id: user.id,
        nombre: user.full_name,
      });
    return { ok: true };
  }

  /** Sale de «Abiertas» hasta esa hora; con `null`, vuelve ahora. */
  async posponer(id: number, user: User, hasta: string | null) {
    const { conversacion } = await this.exigir(id, user);
    if (hasta !== null) {
      if (conversacion.estado === 'cerrada')
        throw new BadRequestException('El chat está cerrado.');
      const falta = new Date(hasta).getTime() - Date.now();
      if (!(falta > 0 && falta <= TOPE_PARA_POSPONER_MS))
        throw new BadRequestException(
          'Elige una hora que no haya pasado, hasta 90 días más.',
        );
    }
    await this.repo.cambiar(id, user.company_id, {
      pospuesta_hasta: hasta && new Date(hasta).toISOString(),
    });
    return { ok: true };
  }

  // ---- Lo que sugiere BelIA (doc 28 §18) ----

  async sugerencia(id: number, user: User) {
    const { conversacion, canal } = await this.exigir(id, user);
    return this.sugerencias.para(user.company_id, conversacion, canal);
  }

  async descartarSugerencia(id: number, user: User, cual: number) {
    await this.exigir(id, user);
    await this.sugerencias.descartar(user, id, cual);
    return { ok: true };
  }

  // ---- La reserva que dejó lista BelIA (doc 28 §22) ----

  /** Un solo toque: reserva, crea el link y se lo manda al cliente. */
  async reservar(id: number, user: User, cual: number) {
    const { canal } = await this.exigir(id, user);
    // Desde un chat de ensayo nunca se bloquea una cabaña de verdad.
    await this.reservas.reservar(
      user,
      id,
      cual,
      esSimulado(canal),
      canal.tipo === 'correo',
    );
    const hecha = await this.reservas.delChat(user.company_id, id);
    if (hecha?.estado !== 'reservada') return hecha;
    try {
      return await this.mandarLink(id, user, cual);
    } catch (error) {
      throw new BadGatewayException(
        `La cabaña quedó reservada, pero falta mandar el link. ${mensajeDe(error)}`,
      );
    }
  }

  /** El link de pago y su aviso al cliente, una sola vez. */
  async mandarLink(id: number, user: User, cual: number) {
    const { conversacion, canal } = await this.exigir(id, user);
    const empresa = user.company_id;
    let r = await this.pagos.guardada(empresa, id);
    if (r?.id === cual && r.estado === 'reservada' && !r.link_pago) {
      await this.pagos.crearLink(user, id, cual, esSimulado(canal));
      r = await this.pagos.guardada(empresa, id);
    }
    const link = r?.link_pago;
    if (!r || r.id !== cual || r.estado !== 'reservada' || !link)
      throw new ConflictException('Esa reserva ya cambió.');
    const yaSalio = (await this.repo.mensajes(id, empresa)).some(
      (m) =>
        m.sentido === 'sale' && m.estado !== 'fallo' && m.texto?.includes(link),
    );
    if (!yaSalio) {
      const texto = avisoDeReserva(r);
      const motivo = await this.salida.salir(canal, conversacion, texto, user);
      if (motivo)
        throw new BadRequestException(`El mensaje no salió: ${motivo}`);
      await this.repo.tomarSiEstaLibre(id, empresa, {
        id: user.id,
        nombre: user.full_name,
      });
    }
    return this.reservas.delChat(empresa, id);
  }

  async liberarReserva(id: number, user: User, cual: number) {
    await this.exigir(id, user);
    await this.pagos.liberar(user, id, cual);
    return this.reservas.delChat(user.company_id, id);
  }

  async descartarReserva(id: number, user: User, cual: number) {
    await this.exigir(id, user);
    await this.reservas.descartar(user, id, cual);
    return { ok: true };
  }

  // ---- La cotización que dejó lista BelIA (doc 28 §32) ----

  async crearCotizacion(id: number, user: User, cual: number) {
    const { conversacion, canal } = await this.exigir(id, user);
    await this.cotizaciones.exigirQueLaVea(user, id, cual);
    await this.cotizaciones.crear(user, canal, conversacion, cual);
    return this.cotizaciones.delChat(user, id);
  }

  async enviarCotizacion(id: number, user: User, cual: number) {
    const { conversacion, canal } = await this.exigir(id, user);
    await this.cotizaciones.exigirQueLaVea(user, id, cual);
    const motivo = await this.cotizaciones.enviar(
      user,
      canal,
      conversacion,
      cual,
    );
    if (motivo) throw new BadRequestException(`No salió: ${motivo}`);
    return this.cotizaciones.delChat(user, id);
  }

  async descartarCotizacion(id: number, user: User, cual: number) {
    await this.exigir(id, user);
    await this.cotizaciones.exigirQueLaVea(user, id, cual);
    await this.cotizaciones.descartar(user, id, cual);
    return { ok: true };
  }

  async responder(
    id: number,
    user: User,
    escrito: string,
    sugerencia?: number,
    respuesta?: number,
    archivo?: ResponderDto['archivo'],
  ) {
    const texto = escrito.trim();
    if (!texto && !archivo) throw new BadRequestException('Escribe algo.');
    const { conversacion, canal } = await this.exigir(id, user);
    if (!canal.activo)
      throw new BadRequestException('Este canal está desconectado.');

    const pdf = archivo
      ? await this.archivos.subido(user.company_id, id, archivo)
      : respuesta &&
        (await this.guardadas.documento(user.company_id, respuesta));
    const motivo = await this.salida.salir(
      canal,
      conversacion,
      texto,
      user,
      pdf || undefined,
    );
    if (motivo !== null) return { enviado: false, motivo };
    await this.repo.tomarSiEstaLibre(id, user.company_id, {
      id: user.id,
      nombre: user.full_name,
    });
    await this.sugerencias.alResponder(user, id, texto, sugerencia);
    return { enviado: true, motivo: null };
  }

  // ---- Los canales ----

  /** Los canales que ve, sin su llave. */
  async canales(user: User) {
    return (await this.canalesDe(user)).map((c) => ({
      id: c.id,
      tipo: c.tipo,
      nombre: c.nombre,
      activo: c.activo,
      ultimo_error: c.ultimo_error,
      belia: c.belia,
      cuando: c.cuando,
      reserva_sola: c.reserva_sola,
      /** Si aquí se puede prender que reserve sola. */
      puede_reservar: esSimulado(c) || this.reservas.puedeReservar,
      cotiza_sola: c.cotiza_sola,
      cierra_sola: c.cierra_sola,
      escribe_primero: c.escribe_primero,
      empresas_a: c.empresas_a,
      pasa_a: c.pasa_a,
      puede_cotizar: tieneDerecho(user.derechos, 'cotizar_con_ia'),
      privado: Boolean(c.solo_para),
    }));
  }

  /** Cómo atiende BelIA en ese canal, y su nombre (doc 28 §31). */
  async configurar(id: number, user: User, dto: ConfigurarCanalDto) {
    const empresa = user.company_id;
    const canal = (await this.canalesDe(user)).find((c) => c.id === id);
    if (!canal) throw new NotFoundException('Ese canal no existe.');
    await this.repo.cambiarCanal(
      id,
      empresa,
      cambiosDelCanal(canal, dto, {
        reservar: this.reservas.puedeReservar,
        cotizar: tieneDerecho(user.derechos, 'cotizar_con_ia'),
        aCargo: await this.permisos.quienesVenElCanal(empresa, canal),
      }),
    );
    this.logger.info(
      { canal: id, usuario: user.id, cambios: dto },
      'cambió la configuración de un canal',
    );
    return this.canales(user);
  }

  private exigirApp(): void {
    if (!this.secreto)
      throw new ServiceUnavailableException(
        'Falta configurar la app de Meta en el servidor.',
      );
  }

  /** Conecta la página dueña de la llave y su Instagram, si lo tiene. Un
   *  canal nuevo nace privado para quien lo conecta (doc 28 §28). */
  async conectar(user: User, llave: string) {
    this.exigirApp();
    try {
      const pagina = await this.meta.pagina(llave.trim());
      const cuentas = cuentasDe(pagina);
      const conocidas = new Map<string, string>();
      for (const c of cuentas) {
        const ya = await this.repo.canalDe(c.tipo, c.id);
        if (ya && ya.company_id !== user.company_id)
          throw new ConflictException(
            'Esa página ya está conectada en otra empresa.',
          );
        if (ya) conocidas.set(c.id, ya.nombre);
      }
      const falta = await activarLosAvisos(this.meta, pagina, {
        app: this.variable('META_APP_ID'),
        secreto: this.secreto,
        palabra: this.variable('META_VERIFY_TOKEN'),
      });
      for (const c of cuentas) {
        const error = falta(c.tipo);
        await this.repo.guardarCanal({
          company_id: user.company_id,
          tipo: c.tipo,
          // Al reconectar se respeta el nombre que le puso el equipo.
          nombre: conocidas.get(c.id) ?? c.nombre,
          id_externo: c.id,
          pagina_id: pagina.id,
          llave_cifrada: cifrar(pagina.llave, this.secreto),
          conectado_por_nombre: user.full_name,
          ...(conocidas.has(c.id) ? {} : { solo_para: [user.id] }),
          ...(error && { ultimo_error: error }),
        });
      }
    } catch (error) {
      if (!(error instanceof ErrorDeMeta)) throw error;
      throw new BadRequestException(
        'Meta no reconoció la llave. Tiene que ser la de una sola página, con permiso de mensajes.',
      );
    }
    return this.canales(user);
  }

  /** Conecta un número de la API oficial. Se suma a los sistemas que ya lo
   *  usan: no lo registra de nuevo ni lo saca de donde está. */
  async conectarWhatsapp(
    user: User,
    dto: { numero: string; cuenta: string; llave: string },
  ) {
    this.exigirApp();
    const llave = dto.llave.trim();
    try {
      const numero = await this.meta.numeroDeWhatsapp(
        llave,
        dto.cuenta,
        dto.numero,
      );
      if (!numero)
        throw new BadRequestException('Ese número no es de esa cuenta.');
      // No se toca nada: habilitarlo mal desconecta el teléfono.
      if (numero.soloTelefono)
        throw new BadRequestException(SOLO_EN_EL_TELEFONO);
      const ya = await this.repo.canalDe('whatsapp', numero.id);
      if (ya && ya.company_id !== user.company_id)
        throw new ConflictException(
          'Ese número ya está conectado en otra empresa.',
        );
      const intactos = await this.meta.suscribirWhatsapp(
        llave,
        dto.cuenta,
        this.variable('META_APP_ID'),
      );
      await this.repo.guardarCanal({
        company_id: user.company_id,
        tipo: 'whatsapp',
        nombre: ya?.nombre ?? numero.nombre,
        id_externo: numero.id,
        pagina_id: null,
        llave_cifrada: cifrar(llave, this.secreto),
        conectado_por_nombre: user.full_name,
        ...(ya ? {} : { solo_para: [user.id] }),
        ...(!intactos && { ultimo_error: CAMBIO_OTRO_SISTEMA }),
      });
    } catch (error) {
      if (!(error instanceof ErrorDeMeta)) throw error;
      throw new BadRequestException(
        'Meta no aceptó esos datos. Revisa los dos identificadores y que la llave tenga permiso de WhatsApp.',
      );
    }
    return this.canales(user);
  }

  /** Deja de recibir y borra la llave. Los chats guardados se quedan. */
  async desconectar(id: number, user: User) {
    if (!(await this.canalesDe(user)).some((c) => c.id === id))
      throw new NotFoundException('Ese canal no existe.');
    await this.repo.cambiarCanal(id, user.company_id, {
      activo: false,
      llave_cifrada: null,
    });
    return this.canales(user);
  }
}
