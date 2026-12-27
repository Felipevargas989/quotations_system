import Anthropic from '@anthropic-ai/sdk';
import {
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import { PinoLogger } from 'nestjs-pino';
import { mensajeDe } from 'src/logging/mensaje-de-error';
import { esGestion } from 'src/quotation-followups/cambio-de-estado';
import { QuotationFollowupsService } from 'src/quotation-followups/quotation-followups.service';
import type { User } from 'src/users/entities/user.entity';
import { UsoDeIaService } from 'src/uso-de-ia/uso-de-ia.service';
import { ChoquesDeFechaService } from '../choques/choques.service';
import { pesos } from '../generar/catalogo';
import { fechaLegible } from '../generar/fechas';
import { costoEnDolares, MODELO_POR_DEFECTO } from '../generar/generar.service';
import { mensajeDelSeguimiento } from '../seguimiento/contexto';
import { seguimientosDe } from '../seguimiento/cuantos-van';
import {
  compromisoVivo,
  ddmm,
  ESTADOS_CON_SEGUIMIENTO,
  fechaEnChile,
  porQueNoEntraAPedido,
  type NotaDeBitacora,
} from '../seguimiento/elegibles';
import {
  notaDelEnvio,
  proximoTrasElEnvio,
  SEGUIMIENTOS_ANTES_DE_LLAMAR,
} from '../seguimiento/envio';
import {
  copiasDelHilo,
  decidirHilo,
  hiloDeLaCotizacion,
  seguimientosSinRespuesta,
  type DecisionDelHilo,
} from '../seguimiento/hilo';
import {
  aTexto,
  ErrorDeOutlook,
  limpiarHtml,
  type MensajeDelBuzon,
  type OutlookDeLaCasa,
} from '../seguimiento/outlook';
import { preguntarALaIA, type Uso } from '../seguimiento/preguntar';
import {
  SeguimientoRepository,
  type FilaDeLaCotizacion,
} from '../seguimiento/seguimiento.repository';
import { SeguimientoConIAService } from '../seguimiento/seguimiento.service';
import { correosDeLaCotizacion } from '../seguimiento/ultimo-correo';
import {
  avisoDeBuzonPersonal,
  buzonCorto,
  firmaDe,
  puedeEnviarDesde,
} from './buzones';
import {
  BUZON_DEL_ENVIO,
  EnvioConBeliaService,
  type EnvioPreparado,
  type EnvioSaltado,
} from './envio-con-belia.service';
import {
  ESQUEMA_DEL_SEGUIMIENTO_PARA_ENVIAR,
  instruccionesDelSeguimientoParaEnviar,
  type RespuestaDelSeguimientoParaEnviar,
} from './instrucciones-del-seguimiento';

// EL SEGUIMIENTO QUE ENVÍA BELIA (doc 20 §20; Felipe, 28-11-2026: «Sí,
// prepáralo» y, al preguntarle qué hacer cuando el hilo está en otro
// buzón: «Siempre desde contacto@»).
//
// Lo mismo que el envío de las solicitadas (§19), con el correo de
// «✉ Generar seguimiento»:
// 1. `preparar`: busca el hilo del cliente SOLO en contacto@ (si estaba en
//    otro buzón, va como correo nuevo desde contacto@), la IA escribe el
//    seguimiento con las reglas de la casa y lo deja listo para salir, sin
//    aviso ámbar y con la firma de contacto@. Devuelve lo que ve la tarjeta.
// 2. `enviar`: con el «Sí, enviar», revisa que la cotización siga enviada o
//    en negociación y que el borrador siga ahí, y lo envía. Anota en la
//    bitácora el envío, lo hablado y el próximo contacto (14 días por
//    correo, o una llamada en 7 cuando ya van tres sin respuesta), igual que
//    cuando sale un borrador del botón.
//
// No adjunta el PDF: la cotización ya salió. En el laboratorio el correo va
// al buzón de ensayo y nunca a un cliente.

/** Cuántos correos del hilo lee completos la IA (los más nuevos). */
const CORREOS_A_LEER = 3;

/** Un borrador del botón que lleva más de un mes esperando ya no cuenta. */
const DIAS_EN_ESPERA = 30;

/** En la tanda («envía los seguimientos»), las que van por otro medio se
 *  saltan con su porqué; a pedido de una persona entra cualquier enviada o
 *  en negociación (como `proponer_seguimiento`). */
export function porQueNoVaEnLaTanda(
  estado: string,
  notas: NotaDeBitacora[],
): string | null {
  const no = porQueNoEntraAPedido(estado);
  if (no) return no;
  const compromiso = compromisoVivo(notas);
  if (compromiso && compromiso.tipo && compromiso.tipo !== 'correo') {
    return `su próximo contacto es por ${compromiso.tipo}, no por correo.`;
  }
  return null;
}

/** Lo que escribió la IA y a dónde iría: todavía no está en ningún buzón. */
export interface SeguimientoEscrito {
  quotation_id: string;
  numero: number;
  cliente: string;
  decision: Exclude<DecisionDelHilo, { modo: 'saltar' }>;
  /** Los últimos correos del hilo, del más nuevo al más viejo. */
  hilo: Array<MensajeDelBuzon & { texto: string }>;
  buzon: string;
  ensayo: boolean;
  sin_respuesta: number;
  para: string;
  para_real: string | null;
  cc: string[];
  asunto: string;
  html: string;
  resumen: string;
  nota: string;
  total: string;
  costo_usd: number | null;
}

/** Sobre qué correo se contesta, o null si va uno nuevo. */
export const sobreCual = (d: SeguimientoEscrito['decision']): string | null =>
  d.modo === 'nuevo' ? null : d.mensaje.id;

/** El hilo está en el buzón personal de otra persona (doc 20 §23). */
export const quedaDeBorrador = (e: SeguimientoEscrito, user: User): boolean =>
  !e.ensayo &&
  e.decision.modo !== 'nuevo' &&
  !puedeEnviarDesde(e.buzon, user.email);

@Injectable()
export class SeguimientoConBeliaService {
  private clienteAnthropic: Anthropic | null = null;

  constructor(
    private readonly lecturas: SeguimientoRepository,
    private readonly seguimiento: SeguimientoConIAService,
    private readonly envio: EnvioConBeliaService,
    private readonly bitacora: QuotationFollowupsService,
    private readonly choques: ChoquesDeFechaService,
    private readonly logger: PinoLogger,
    // Lo gastado queda anotado (migración 228).
    @Optional() private readonly usoDeIa?: UsoDeIaService,
  ) {
    this.logger.setContext(SeguimientoConBeliaService.name);
  }

  protected cliente(): Anthropic {
    if (!this.clienteAnthropic) {
      this.clienteAnthropic = new Anthropic({ maxRetries: 4 });
    }
    return this.clienteAnthropic;
  }

  get modelo(): string {
    return process.env.MODELO_SEGUIMIENTO?.trim() || MODELO_POR_DEFECTO;
  }

  private outlook(): OutlookDeLaCasa {
    return this.seguimiento.llaveDeOutlook();
  }

  /** Paso 1: el seguimiento listo para salir, o por qué no. `aPedido`: la
   *  persona nombró la cotización; si no, viene de la tanda. */
  async preparar(
    quotationId: string,
    user: User,
    aPedido: boolean,
  ): Promise<EnvioPreparado | EnvioSaltado> {
    const e = await this.escribir(quotationId, user, { aPedido });
    return 'motivo' in e ? e : this.dejarListo(e, user);
  }

  /** Busca el hilo y lo escribe, sin tocar ningún buzón. `soloLeer`: con los
   *  buzones de verdad aunque sea el laboratorio (doc 18 §12). */
  async escribir(
    quotationId: string,
    user: User,
    { aPedido, soloLeer }: { aPedido: boolean; soloLeer?: boolean },
  ): Promise<SeguimientoEscrito | EnvioSaltado> {
    if (!process.env.ANTHROPIC_API_KEY?.trim()) {
      throw new ServiceUnavailableException(
        'Falta la llave de Anthropic en el motor: el seguimiento no se puede escribir.',
      );
    }
    const companyId = user.company_id;
    const q = await this.lecturas.cotizacion(quotationId, companyId);
    if (!q) throw new NotFoundException('Cotización no encontrada.');
    const cliente = q.clients?.name?.trim() || 'sin cliente';
    const saltada = (motivo: string): EnvioSaltado => ({
      quotation_id: q.id,
      numero: q.quotation_number,
      cliente,
      motivo,
    });
    const notas = await this.lecturas.bitacora(q.id, companyId);
    const no = aPedido
      ? porQueNoEntraAPedido(q.quotation_status)
      : porQueNoVaEnLaTanda(q.quotation_status, notas);
    if (no) return saltada(no);
    if ((await this.choques.cotizacionesConTope(companyId)).has(q.id)) {
      return saltada(
        'tiene tope de calendario con una aceptada: decide primero si sigue con su fecha.',
      );
    }
    // Un borrador de «✉ Generar seguimiento» que espera en Outlook: no se
    // escribe otro encima.
    const desde = new Date(
      Date.now() - DIAS_EN_ESPERA * 86_400_000,
    ).toISOString();
    const enEspera = await this.lecturas
      .borradoresEnEspera(companyId, desde, q.id)
      .catch(() => []);
    if (enEspera.length > 0) {
      return saltada(
        `ya hay un borrador de seguimiento esperando en Outlook (${enEspera[0].buzon.split('@')[0]}@): envíalo o bórralo desde ahí.`,
      );
    }
    const hoy = fechaEnChile();
    const fecha = q.event_date ? q.event_date.slice(0, 10) : null;
    const fin = q.event_end_date ? q.event_end_date.slice(0, 10) : fecha;
    if (fin && fin < hoy) return saltada('el evento ya pasó.');
    const correos = correosDeLaCotizacion(q);
    if (correos.length === 0) {
      return saltada(
        'el cliente no tiene un correo útil: el seguimiento va por otro canal.',
      );
    }

    const { outlook, ensayo, ...donde } = await this.ubicar(
      q,
      notas,
      correos,
      soloLeer,
    );
    const { decision, buzon } = donde;
    if (decision.modo === 'saltar') return saltada(decision.motivo);
    let delHilo: SeguimientoEscrito['hilo'] = [];
    let sinRespuesta = seguimientosDe(notas).van;
    try {
      if (decision.modo !== 'nuevo') {
        // Los de WhatsApp están solo en la bitácora; los que el equipo mandó
        // sin anotar, solo en el hilo.
        sinRespuesta = Math.max(
          sinRespuesta,
          seguimientosSinRespuesta({
            mensajes: decision.hilo,
            esDeLaCasa: (c) => outlook.esDeLaCasa(c),
            esDeEventia: (c) => outlook.esDeEventia(c),
          }),
        );
        // Al revisarlos ya no se escribe otro: ni se le pide a la IA.
        if (soloLeer && sinRespuesta >= SEGUIMIENTOS_ANTES_DE_LLAMAR)
          return saltada(
            `toca llamar: lleva ${sinRespuesta} seguimientos y no responde.`,
          );
        delHilo = await Promise.all(
          decision.hilo
            .filter((m) => !m.borrador)
            .slice(0, CORREOS_A_LEER)
            .map(async (m) => ({
              ...m,
              texto: await outlook.leerTexto(buzon, m.id),
            })),
        );
      }
    } catch (e) {
      throw this.errorDeOutlook(e, q.quotation_number);
    }

    const contacto =
      q.clients?.client_contacts?.find((c) => c.id === q.client_contact_id) ??
      null;
    const uso: Uso = {
      entrada: 0,
      escrituraCache: 0,
      lecturaCache: 0,
      salida: 0,
    };
    const r = (await preguntarALaIA(
      this.cliente(),
      this.modelo,
      this.logger,
      mensajeDelSeguimiento({
        numero: q.quotation_number,
        estado: q.quotation_status,
        tipoEvento: q.event_type ?? '',
        fecha,
        fin,
        personas: Number(q.people_count) || 0,
        ninos: Number(q.children_count) || 0,
        total: Number(q.total_amount) || 0,
        enviada: q.sent_at,
        cliente: q.clients?.name ?? '',
        tipoCliente: q.clients?.client_type ?? null,
        contacto: contacto?.name ?? q.contact_name,
        correo: correos[0],
        observaciones: q.observations,
        comentarioInterno: q.comentario_interno,
        notas,
        hoy,
        modo: decision.modo,
        // La voz es la del buzón de donde sale; en el laboratorio, la de
        // contacto@ (el buzón de ensayo es felipe@).
        buzon: ensayo ? BUZON_DEL_ENVIO : buzon,
        hilo: delHilo,
      }),
      uso,
      {
        esquema: ESQUEMA_DEL_SEGUIMIENTO_PARA_ENVIAR,
        instrucciones: instruccionesDelSeguimientoParaEnviar,
      },
    )) as RespuestaDelSeguimientoParaEnviar;
    const costo = costoEnDolares(this.modelo, uso);
    void this.usoDeIa?.anotar({
      companyId,
      funcion: 'seguimiento_belia',
      modelo: this.modelo,
      quotationId: q.id,
      uso,
      costo,
    });
    if (r.accion === 'saltar') {
      return saltada(r.motivo.trim() || 'la IA decidió no escribirlo.');
    }
    const html = limpiarHtml(r.cuerpo_html).trim();
    if (!html) {
      throw new UnprocessableEntityException(
        `La IA devolvió vacío el seguimiento de la N° ${q.quotation_number}. Vuelve a pedirlo.`,
      );
    }
    // Alguien pudo anotar una gestión mientras la IA escribía.
    const notasAhora = await this.lecturas.bitacora(q.id, companyId);
    if (notasAhora.length !== notas.length) {
      return saltada(
        'alguien anotó una gestión mientras se escribía: revisa la bitácora y pídemelo de nuevo.',
      );
    }

    return {
      quotation_id: q.id,
      numero: q.quotation_number,
      cliente,
      decision,
      hilo: delHilo,
      buzon,
      ensayo,
      sin_respuesta: sinRespuesta,
      // En el laboratorio, `preparar` lo manda al mismo buzón de ensayo.
      para: ensayo ? buzon : correos[0],
      para_real: ensayo ? correos[0] : null,
      cc:
        decision.modo === 'nuevo' || ensayo
          ? []
          : copiasDelHilo(decision.mensaje, correos, (c) =>
              outlook.esDeLaCasa(c),
            ),
      asunto:
        r.asunto.trim() ||
        `Cotización N° ${q.quotation_number}${fecha ? `: ${fechaLegible(fecha)}` : ''}`,
      html,
      resumen: r.angulo.trim(),
      nota: r.nota.trim(),
      total: pesos(Number(q.total_amount) || 0),
      costo_usd: costo,
    };
  }

  /** El hilo de la cotización, en los buzones de la casa en orden (doc 20
   *  §23; Felipe, 01-12: «que salga del buzón donde está el hilo»): se queda
   *  con el primero que lo tenga. Sin hilo, correo nuevo desde contacto@. En
   *  el laboratorio solo existe el buzón de ensayo, salvo con `soloLeer`. */
  private async ubicar(
    q: FilaDeLaCotizacion,
    notas: NotaDeBitacora[],
    correos: string[],
    soloLeer = false,
  ) {
    const de = soloLeer
      ? { buzon: BUZON_DEL_ENVIO, ensayo: false }
      : this.envio.buzon();
    const outlook =
      soloLeer && this.envio.buzon().ensayo
        ? this.seguimiento.outlookQueSoloLee()
        : this.outlook();
    const esDeLaCasa = (c: string) => outlook.esDeLaCasa(c);
    const esDeEventia = (c: string) => outlook.esDeEventia(c);
    const deLaCotizacion = {
      numero: q.quotation_number,
      creada: q.created_at,
      esDeEventia,
    };
    const encontrados: Array<{ buzon: string; mensajes: MensajeDelBuzon[] }> =
      [];
    try {
      for (const b of de.ensayo ? [de.buzon] : outlook.buzones) {
        const mensajes = (
          await Promise.all(correos.map((c) => outlook.buscar(b, c)))
        ).flat();
        const unicos = [...new Map(mensajes.map((m) => [m.id, m])).values()];
        encontrados.push({ buzon: b, mensajes: unicos });
        if (hiloDeLaCotizacion({ mensajes: unicos, ...deLaCotizacion })) break;
      }
    } catch (e) {
      throw this.errorDeOutlook(e, q.quotation_number);
    }
    const decision = decidirHilo({
      encontrados,
      esDeLaCasa,
      ...deLaCotizacion,
      ultimaGestion: notas.filter(esGestion).at(-1)?.created_at ?? null,
      buzonParaNuevo: de.buzon,
    });
    return {
      outlook,
      ensayo: de.ensayo,
      decision,
      buzon: decision.modo === 'saltar' ? de.buzon : decision.buzon,
    };
  }

  /** Lo escrito, de borrador en su buzón, para enviarlo con el «Sí». */
  private async dejarListo(
    e: SeguimientoEscrito,
    user: User,
  ): Promise<EnvioPreparado> {
    const { decision, buzon, ensayo, html, para, cc, asunto } = e;
    const outlook = this.outlook();
    // Un buzón personal no envía (§23): queda el borrador de siempre, con
    // el aviso ámbar, para su dueño.
    const soloBorrador = quedaDeBorrador(e, user);
    let borrador: { id: string; enlace: string | null; hilo: string | null };
    try {
      const creado =
        soloBorrador && decision.modo !== 'nuevo'
          ? await outlook.borradorDeSeguimiento(
              buzon,
              decision.mensaje.id,
              html,
              para,
              cc,
              firmaDe(buzon),
            )
          : await outlook.borradorParaEnviar({
              buzon,
              idMensaje: sobreCual(decision),
              html,
              para,
              cc,
              asunto,
              firma: firmaDe(buzon),
              ensayo,
            });
      const inmutable = await outlook.idInmutable(buzon, creado.id);
      borrador = {
        id: inmutable.id,
        enlace: creado.enlace,
        hilo: inmutable.hilo ?? creado.hilo ?? null,
      };
    } catch (error) {
      throw this.errorDeOutlook(error, e.numero);
    }
    this.logger.info(
      `N° ${e.numero}: seguimiento listo en ${buzon} (${decision.modo}${soloBorrador ? ', queda como borrador' : ''})${e.costo_usd != null ? ` · US$ ${e.costo_usd.toFixed(3)}` : ''}`,
    );
    return this.preparado(e, soloBorrador, borrador);
  }

  private preparado(
    e: SeguimientoEscrito,
    soloBorrador: boolean,
    borrador: { id: string; enlace: string | null; hilo: string | null },
  ): EnvioPreparado {
    const enHilo = e.decision.modo !== 'nuevo';
    return {
      clase: 'seguimiento',
      ...(soloBorrador ? { solo_borrador: true, modo: e.decision.modo } : {}),
      hilo_id: borrador.hilo,
      sin_respuesta: e.sin_respuesta,
      quotation_id: e.quotation_id,
      numero: e.numero,
      cliente: e.cliente,
      para: e.para,
      cc: e.cc,
      para_real: e.para_real,
      buzon: e.buzon,
      en_hilo: enHilo,
      asunto: enHilo ? (e.hilo[0]?.asunto ?? e.asunto) : e.asunto,
      borrador_id: borrador.id,
      enlace: borrador.enlace,
      texto: aTexto(e.html),
      resumen: e.resumen,
      nota: e.nota,
      total: e.total,
      costo_usd: e.costo_usd,
    };
  }

  /** Manda lo que la persona revisó en la ventana (doc 18 §12), sin volver a
   *  pasar por la IA. El hilo y a quién va se buscan de nuevo: si llegó o
   *  salió algo después de `sobre`, no sale. En el laboratorio no se manda
   *  nada y lo demás queda igual. */
  async enviarRevisado(
    quotationId: string,
    user: User,
    p: {
      sobre: string | null;
      html: string;
      asunto: string;
      nota: string;
      resumen: string;
      deVerdad: boolean;
    },
  ): Promise<EnvioPreparado> {
    const q = await this.lecturas.cotizacion(quotationId, user.company_id);
    if (!q) throw new NotFoundException('La cotización ya no existe.');
    const notas = await this.lecturas.bitacora(q.id, user.company_id);
    const correos = correosDeLaCotizacion(q);
    if (!correos.length)
      throw new ConflictException('El cliente ya no tiene un correo útil.');
    const { decision, buzon, outlook } = await this.ubicar(
      q,
      notas,
      correos,
      true,
    );
    if (decision.modo === 'saltar')
      throw new ConflictException(`No salió: ${decision.motivo}`);
    if (sobreCual(decision) !== p.sobre)
      throw new ConflictException(
        'Hay un correo más nuevo en este hilo. Vuelve a escribir el seguimiento.',
      );
    const hilo = decision.modo === 'nuevo' ? [] : decision.hilo;
    const e: SeguimientoEscrito = {
      quotation_id: q.id,
      numero: q.quotation_number,
      cliente: q.clients?.name?.trim() || 'sin cliente',
      decision,
      hilo: hilo.map((m) => ({ ...m, texto: '' })),
      buzon,
      ensayo: false,
      sin_respuesta: Math.max(
        seguimientosDe(notas).van,
        seguimientosSinRespuesta({
          mensajes: hilo,
          esDeLaCasa: (c) => outlook.esDeLaCasa(c),
          esDeEventia: (c) => outlook.esDeEventia(c),
        }),
      ),
      para: correos[0],
      para_real: null,
      cc:
        decision.modo === 'nuevo'
          ? []
          : copiasDelHilo(decision.mensaje, correos, (c) =>
              outlook.esDeLaCasa(c),
            ),
      asunto: p.asunto.trim() || `Cotización N° ${q.quotation_number}`,
      html: p.html,
      resumen: p.resumen.trim(),
      nota: p.nota.trim(),
      total: pesos(Number(q.total_amount) || 0),
      costo_usd: null,
    };
    if (!p.deVerdad) {
      const ensayo = `ensayo-${randomUUID()}`;
      const simulado = this.preparado(e, quedaDeBorrador(e, user), {
        id: ensayo,
        enlace: null,
        hilo: hilo[0]?.hilo ?? ensayo,
      });
      if (!simulado.solo_borrador)
        await this.anotarEnvio(simulado, user, q.event_date);
      return simulado;
    }
    const listo = await this.dejarListo(e, user);
    try {
      await this.enviar(listo, user);
    } catch (error) {
      // Un borrador que no salió frenaría el próximo intento.
      const sigue = await outlook
        .estadoDelBorrador(listo.buzon, listo.borrador_id)
        .catch(() => null);
      if (sigue?.estado === 'borrador')
        await outlook
          .botarBorrador(listo.buzon, listo.borrador_id)
          .catch(() => undefined);
      throw error;
    }
    return listo;
  }

  /** Paso 2, con el «Sí, enviar». */
  async enviar(
    e: EnvioPreparado,
    user: User,
  ): Promise<{ enviado_a: string; aviso: string }> {
    const companyId = user.company_id;
    const q = await this.lecturas.cotizacion(e.quotation_id, companyId);
    if (!q) throw new NotFoundException('La cotización ya no existe.');
    if (!ESTADOS_CON_SEGUIMIENTO.includes(q.quotation_status)) {
      throw new ConflictException(
        `La N° ${q.quotation_number} ya no está enviada ni en negociación (está ${q.quotation_status}): no envié el seguimiento.`,
      );
    }
    const outlook = this.outlook();
    try {
      const estado = await outlook.estadoDelBorrador(e.buzon, e.borrador_id);
      if (estado.estado !== 'borrador') {
        throw new ConflictException(
          `El seguimiento de la N° ${q.quotation_number} ya no está en Outlook (${estado.estado === 'enviado' ? 'ya salió' : 'lo borraron'}). Pídemelo de nuevo.`,
        );
      }
      // Un buzón que no es de los compartidos nunca envía, diga lo que
      // diga la propuesta guardada (§23).
      if (
        !e.solo_borrador &&
        (e.para_real || puedeEnviarDesde(e.buzon, user.email))
      ) {
        await outlook.enviar(e.buzon, e.borrador_id);
      } else {
        return await this.dejarComoBorrador(e, user, q.quotation_number);
      }
    } catch (error) {
      throw this.errorDeOutlook(error, q.quotation_number);
    }

    return this.anotarEnvio(e, user, q.event_date);
  }

  /** Ya salió: lo que sigue no lo rompe. El próximo contacto, con la misma
   *  regla que cuando sale un borrador del botón (doc 18 §9). */
  private async anotarEnvio(
    e: EnvioPreparado,
    user: User,
    evento: string | null,
  ): Promise<{ enviado_a: string; aviso: string }> {
    const enviado = new Date().toISOString();
    const sinRespuesta = (e.sin_respuesta ?? 0) + 1;
    const proximo = proximoTrasElEnvio(enviado, sinRespuesta, evento);
    const desde = `${e.buzon.split('@')[0]}@`;
    await this.bitacora
      .crearComoBeliaAPedidoDe(user, {
        quotation_id: e.quotation_id,
        tipo: proximo?.tipo ?? 'correo',
        next_contact_date: proximo?.fecha ?? null,
        note: `${notaDelEnvio({
          buzon: e.buzon,
          enviado,
          conElBorrador: true,
          sinRespuesta,
          proximo,
        })}${e.en_hilo ? '' : ' Fue como correo nuevo (no había hilo en contacto@).'}${e.nota ? ` Lo hablado: ${e.nota}` : ''}`,
      })
      .catch((err: unknown) =>
        this.logger.warn(`no pude anotar el seguimiento: ${mensajeDe(err)}`),
      );
    this.logger.info(
      `N° ${e.numero}: seguimiento enviado por Bela a ${e.para} desde ${e.buzon}; próximo contacto ${proximo ? `${proximo.tipo} el ${proximo.fecha}` : 'ninguno'}`,
    );
    return {
      enviado_a: e.para,
      aviso: `Seguimiento enviado a ${e.para} desde ${desde}${e.en_hilo ? ', en su hilo' : ''}.${proximo ? ` Próximo contacto: ${proximo.tipo} el ${ddmm(proximo.fecha)}.` : ''}`,
    };
  }

  /** El «Sí» de un seguimiento cuyo hilo está en un buzón personal (§23):
   *  no se envía. Queda el borrador para su dueño, anotado como los de
   *  «✉ Generar seguimiento»: cuando salga, Eventia anota el envío y el
   *  próximo contacto solo (doc 18 §9). */
  private async dejarComoBorrador(
    e: EnvioPreparado,
    user: User,
    numero: number,
  ): Promise<{ enviado_a: string; aviso: string }> {
    await this.lecturas
      .registrarBorrador({
        company_id: user.company_id,
        quotation_id: e.quotation_id,
        buzon: e.buzon,
        modo: e.modo ?? 'seguimiento',
        borrador_id: e.borrador_id,
        hilo_id: e.hilo_id ?? null,
        enlace: e.enlace,
        angulo: e.resumen || null,
        creado_por: user.id ?? null,
      })
      .catch((err: unknown) =>
        this.logger.warn(
          `N° ${numero}: no pude guardar el borrador para ver cuándo sale: ${mensajeDe(err)}`,
        ),
      );
    await this.bitacora
      .crearComoBeliaAPedidoDe(user, {
        quotation_id: e.quotation_id,
        tipo: 'correo',
        next_contact_date: null,
        note: `Borrador de seguimiento con IA listo en el hilo de ${e.buzon}${e.resumen ? `: ${e.resumen}` : ''}. Es un buzón personal: lo revisa y lo envía su dueño desde Outlook.`,
      })
      .catch((err: unknown) =>
        this.logger.warn(`no pude anotar el borrador: ${mensajeDe(err)}`),
      );
    this.logger.info(
      `N° ${numero}: seguimiento de Bela dejado como borrador en ${e.buzon}`,
    );
    return {
      enviado_a: e.para,
      aviso: `No lo envié: ${avisoDeBuzonPersonal(e.buzon)} Ya está en ${buzonCorto(e.buzon)}.`,
    };
  }

  private errorDeOutlook(error: unknown, numero: number): Error {
    if (error instanceof ErrorDeOutlook) {
      this.logger.error(`N° ${numero}: Outlook falló: ${error.message}`);
      return new ServiceUnavailableException(
        error.status === 401 || error.status === 400
          ? `Outlook no aceptó el seguimiento de la N° ${numero} (${error.message.slice(0, 160)}).`
          : `Outlook no respondió bien con la N° ${numero} (${error.status}). Vuelve a intentarlo en un rato.`,
      );
    }
    return error instanceof Error ? error : new Error(String(error));
  }
}
