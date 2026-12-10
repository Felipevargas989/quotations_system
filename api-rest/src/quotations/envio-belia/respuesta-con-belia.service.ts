import Anthropic from '@anthropic-ai/sdk';
import {
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { mensajeDe } from 'src/logging/mensaje-de-error';
import { QuotationFollowupsService } from 'src/quotation-followups/quotation-followups.service';
import type { User } from 'src/users/entities/user.entity';
import { UsoDeIaService } from 'src/uso-de-ia/uso-de-ia.service';
import { pesos } from '../generar/catalogo';
import { fechaLegible } from '../generar/fechas';
import { costoEnDolares, MODELO_POR_DEFECTO } from '../generar/generar.service';
import { mensajeDelSeguimiento } from '../seguimiento/contexto';
import { fechaEnChile } from '../seguimiento/elegibles';
import {
  copiasDelHilo,
  decidirRespuesta,
  hiloDeLaCotizacion,
} from '../seguimiento/hilo';
import {
  aTexto,
  ErrorDeOutlook,
  limpiarHtml,
  type AdjuntoDeOutlook,
  type MensajeDelBuzon,
  type OutlookDeLaCasa,
} from '../seguimiento/outlook';
import { preguntarALaIA, type Uso } from '../seguimiento/preguntar';
import { SeguimientoRepository } from '../seguimiento/seguimiento.repository';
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
import { instruccionesDeLaRespuestaParaEnviar } from './instrucciones-de-la-respuesta';
import {
  ESQUEMA_DEL_SEGUIMIENTO_PARA_ENVIAR,
  type RespuestaDelSeguimientoParaEnviar,
} from './instrucciones-del-seguimiento';

// EL CORREO A PEDIDO QUE ENVÍA BELIA (doc 20 §22; Felipe, 01-12-2026: «que
// BelIA sea capaz de enviar ese correo, una vez que yo le confirme y ponga
// enviar, o enviar todos»).
//
// Igual que el envío de las solicitadas (§19) y de los seguimientos (§20),
// con el correo de «Respóndele a este cliente» (§18, sprint 3):
// 1. `preparar`: busca el hilo del cliente SOLO en contacto@ (la decisión
//    del 28-11: «siempre desde contacto@») y solo el de la cotización (si no
//    hay, correo nuevo), la IA escribe lo que la persona
//    pidió con las reglas de la casa y queda listo para salir, con la firma
//    de contacto@. Vale para cualquier estado: lo pidió una persona que ve
//    la cotización.
// 2. `enviar`: con el «Sí, enviar», revisa que el borrador siga ahí, le
//    cuelga los adjuntos que le pasan (las facturas vigentes del evento,
//    §21) y lo envía. Anota el envío en la bitácora, sin próximo contacto.
//
// Quién puede y qué facturas van lo decide BelIA
// (`asistente/propuestas/envio-desde-el-chat.ts`); acá no se lee la
// facturación. En el laboratorio va al buzón de ensayo, nunca a un cliente.

/** Cuántos correos del hilo lee completos la IA (los más nuevos). */
const CORREOS_A_LEER = 3;

/** Las facturas que el correo nombra y adjunta (doc 20 §21). */
export type FacturasDelCorreo = {
  /** Una por factura, para la IA: «Factura N° 386, del 08-11-2026, por…». */
  lineas: string[];
  /** Como las ve la persona en la tarjeta: «Factura N° 386 ($2.805.800)». */
  rotulos: string[];
  /** Los folios, para revisar en el «Sí» que sigan siendo las mismas. */
  folios: (number | null)[];
};

@Injectable()
export class RespuestaConBeliaService {
  private clienteAnthropic: Anthropic | null = null;

  constructor(
    private readonly lecturas: SeguimientoRepository,
    private readonly seguimiento: SeguimientoConIAService,
    private readonly envio: EnvioConBeliaService,
    private readonly bitacora: QuotationFollowupsService,
    private readonly logger: PinoLogger,
    @Optional() private readonly usoDeIa?: UsoDeIaService,
  ) {
    this.logger.setContext(RespuestaConBeliaService.name);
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

  /** Paso 1: el correo listo para salir, o por qué no. */
  async preparar(
    quotationId: string,
    user: User,
    instruccion: string,
    facturas: FacturasDelCorreo | null,
    /** La persona pidió expresamente que vaya «en el hilo» (doc 20 §27):
     *  sin hilo de la cotización, va en el último hilo con el cliente. */
    enElHilo = false,
  ): Promise<EnvioPreparado | EnvioSaltado> {
    if (!process.env.ANTHROPIC_API_KEY?.trim()) {
      throw new ServiceUnavailableException(
        'Falta la llave de Anthropic en el motor: el correo no se puede escribir.',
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
    const correos = correosDeLaCotizacion(q);
    if (correos.length === 0) {
      return saltada('el cliente no tiene un correo útil.');
    }
    const notas = await this.lecturas.bitacora(q.id, companyId);
    const { buzon: buzonDeContacto, ensayo } = this.envio.buzon();
    const outlook = this.outlook();
    let buzon = buzonDeContacto;
    const esDeLaCasa = (c: string) => outlook.esDeLaCasa(c);

    // Responde SOLO en el hilo propio de la cotización. Si no existe, va
    // como correo nuevo: nunca en otro hilo del cliente (un correo que sale
    // sin que nadie lo retoque no puede colgarse de una conversación ajena;
    // en el laboratorio, el «último correo del cliente» era un aviso
    // automático de Eventia).
    //
    // Salvo que la persona lo pida expresamente «en el hilo» (doc 20 §27;
    // la factura 416 de la 500, el 10-12-2026, salió como correo nuevo
    // porque el hilo real estaba en felipe@ con otro asunto): entonces, sin
    // hilo de la cotización, va en el último hilo con el cliente
    // (`decidirRespuesta`), y la tarjeta muestra su asunto y su buzón antes
    // del «Sí».
    let mensajeDelHilo: MensajeDelBuzon | null = null;
    let delHilo: Array<MensajeDelBuzon & { texto: string }> = [];
    let hiloDelCliente = false;
    let sinHiloConElCliente = false;
    try {
      // Los buzones de la casa en orden (§23): el primero que tenga el hilo
      // de la cotización. En el laboratorio solo existe el de ensayo.
      let hilo: MensajeDelBuzon[] | null = null;
      const encontrados: Array<{ buzon: string; mensajes: MensajeDelBuzon[] }> =
        [];
      for (const b of ensayo ? [buzonDeContacto] : outlook.buzones) {
        const mensajes = (
          await Promise.all(correos.map((c) => outlook.buscar(b, c)))
        ).flat();
        const unicos = [...new Map(mensajes.map((m) => [m.id, m])).values()];
        encontrados.push({ buzon: b, mensajes: unicos });
        hilo = hiloDeLaCotizacion({
          mensajes: unicos,
          numero: q.quotation_number,
          creada: q.created_at,
          esDeEventia: (c) => outlook.esDeEventia(c),
        });
        if (hilo?.length) {
          buzon = b;
          break;
        }
      }
      if (!hilo?.length && enElHilo) {
        // Ya se recorrieron todos los buzones sin el hilo de la cotización:
        // el del correo más reciente del cliente. Los avisos de Eventia no
        // cuentan como correo del cliente.
        const d = decidirRespuesta({
          encontrados,
          esDeLaCasa: (c) => esDeLaCasa(c) || outlook.esDeEventia(c),
          esDeEventia: (c) => outlook.esDeEventia(c),
          buzonParaNuevo: buzonDeContacto,
          numero: q.quotation_number,
          creada: q.created_at,
        });
        if (d.modo === 'saltar') return saltada(d.motivo);
        if (d.modo === 'responder') {
          buzon = d.buzon;
          hilo = d.hilo;
          hiloDelCliente = true;
        } else {
          sinHiloConElCliente = true;
        }
      }
      if (hilo?.some((m) => m.borrador)) {
        return saltada(`ya hay un borrador en el hilo de ${buzon}.`);
      }
      if (hilo?.length) {
        mensajeDelHilo = hilo[0];
        delHilo = await Promise.all(
          hilo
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

    const hoy = fechaEnChile();
    const fecha = q.event_date ? q.event_date.slice(0, 10) : null;
    const fin = q.event_end_date ? q.event_end_date.slice(0, 10) : fecha;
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
        modo: mensajeDelHilo ? 'responder' : 'nuevo',
        // La voz es la del buzón de donde sale; en el laboratorio, la de
        // contacto@.
        buzon: ensayo ? BUZON_DEL_ENVIO : buzon,
        hilo: delHilo,
        instruccion,
        facturas: facturas?.lineas,
      }),
      uso,
      {
        esquema: ESQUEMA_DEL_SEGUIMIENTO_PARA_ENVIAR,
        instrucciones: instruccionesDeLaRespuestaParaEnviar,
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
        `La IA devolvió vacío el correo de la N° ${q.quotation_number}. Vuelve a pedirlo.`,
      );
    }

    const cc =
      !mensajeDelHilo || ensayo
        ? []
        : copiasDelHilo(mensajeDelHilo, correos, esDeLaCasa);
    const asunto =
      r.asunto.trim() ||
      `Evento N° ${q.quotation_number}${fecha ? `: ${fechaLegible(fecha)}` : ''}`;
    const para = ensayo ? buzon : correos[0];
    // Un buzón personal no envía (§23): queda el borrador, con el aviso
    // ámbar, para su dueño.
    const soloBorrador =
      !ensayo &&
      Boolean(mensajeDelHilo) &&
      !puedeEnviarDesde(buzon, user.email);
    let borrador: { id: string; enlace: string | null };
    try {
      const creado =
        soloBorrador && mensajeDelHilo
          ? await outlook.borradorDeSeguimiento(
              buzon,
              mensajeDelHilo.id,
              html,
              para,
              cc,
              firmaDe(buzon),
            )
          : await outlook.borradorParaEnviar({
              buzon,
              idMensaje: mensajeDelHilo?.id ?? null,
              html,
              para,
              cc,
              asunto,
              firma: firmaDe(buzon),
              ensayo,
            });
      const inmutable = await outlook.idInmutable(buzon, creado.id);
      borrador = { id: inmutable.id, enlace: creado.enlace };
    } catch (e) {
      throw this.errorDeOutlook(e, q.quotation_number);
    }
    this.logger.info(
      `N° ${q.quotation_number}: correo a pedido listo en ${buzon}${costo != null ? ` · US$ ${costo.toFixed(3)}` : ''}`,
    );
    return {
      clase: 'respuesta',
      ...(soloBorrador ? { solo_borrador: true } : {}),
      adjuntos: facturas?.rotulos ?? [],
      folios: facturas?.folios ?? [],
      quotation_id: q.id,
      numero: q.quotation_number,
      cliente,
      para,
      cc,
      para_real: ensayo ? correos[0] : null,
      buzon,
      en_hilo: Boolean(mensajeDelHilo),
      ...(hiloDelCliente ? { hilo_del_cliente: true } : {}),
      ...(sinHiloConElCliente ? { sin_hilo_con_el_cliente: true } : {}),
      asunto: mensajeDelHilo ? (delHilo[0]?.asunto ?? asunto) : asunto,
      borrador_id: borrador.id,
      enlace: borrador.enlace,
      texto: aTexto(html),
      resumen: r.angulo.trim(),
      nota: r.nota.trim(),
      total: pesos(Number(q.total_amount) || 0),
      costo_usd: costo,
    };
  }

  /** Paso 2, con el «Sí, enviar». `adjuntos`: los PDF que van (las facturas
   *  vigentes, ya revisadas por quien llama). Si uno no se puede colgar, el
   *  correo NO sale: diría «adjunta» sin el archivo. */
  async enviar(
    e: EnvioPreparado,
    user: User,
    adjuntos: AdjuntoDeOutlook[],
  ): Promise<{ enviado_a: string; aviso: string }> {
    const q = await this.lecturas.cotizacion(e.quotation_id, user.company_id);
    if (!q) throw new NotFoundException('La cotización ya no existe.');
    const outlook = this.outlook();
    let dejado = false;
    try {
      const estado = await outlook.estadoDelBorrador(e.buzon, e.borrador_id);
      if (estado.estado !== 'borrador') {
        throw new ConflictException(
          `El correo de la N° ${q.quotation_number} ya no está en Outlook (${estado.estado === 'enviado' ? 'ya salió' : 'lo borraron'}). Pídemelo de nuevo.`,
        );
      }
      for (const a of adjuntos) {
        await outlook.adjuntar(e.buzon, e.borrador_id, a);
      }
      // Un buzón que no es de los compartidos nunca envía, diga lo que
      // diga la propuesta guardada (§23).
      if (
        !e.solo_borrador &&
        (e.para_real || puedeEnviarDesde(e.buzon, user.email))
      ) {
        await outlook.enviar(e.buzon, e.borrador_id);
      } else {
        dejado = true;
      }
    } catch (error) {
      throw this.errorDeOutlook(error, q.quotation_number);
    }

    const desde = buzonCorto(e.buzon);
    const conAdjuntos = e.adjuntos?.length
      ? `, con ${e.adjuntos.join(', ')} en PDF`
      : '';
    if (dejado) {
      await this.bitacora
        .crearComoBeliaAPedidoDe(user, {
          quotation_id: q.id,
          tipo: 'correo',
          next_contact_date: null,
          note: `Borrador de correo con IA listo en el hilo de ${e.buzon}${e.hilo_del_cliente ? ` («${e.asunto}», el último con el cliente)` : ''}${conAdjuntos}${e.resumen ? `: ${e.resumen}` : ''}. Es un buzón personal: lo revisa y lo envía su dueño desde Outlook.`,
        })
        .catch((err: unknown) =>
          this.logger.warn(`no pude anotar el borrador: ${mensajeDe(err)}`),
        );
      return {
        enviado_a: e.para,
        aviso: `No lo envié: ${avisoDeBuzonPersonal(e.buzon)} Ya está en ${desde}${conAdjuntos}.`,
      };
    }
    // Ya salió: lo que sigue no lo rompe.
    await this.bitacora
      .crearComoBeliaAPedidoDe(user, {
        quotation_id: q.id,
        tipo: 'correo',
        next_contact_date: null,
        note: `Correo enviado a ${e.para} desde ${desde}${e.en_hilo ? (e.hilo_del_cliente ? `, en el hilo «${e.asunto}» (el último con el cliente; no es el de la cotización)` : ', en su hilo') : ' (correo nuevo)'}${conAdjuntos}.${e.nota ? ` Se le dijo: ${e.nota}` : ''}`,
      })
      .catch((err: unknown) =>
        this.logger.warn(`no pude anotar el correo: ${mensajeDe(err)}`),
      );
    this.logger.info(
      `N° ${q.quotation_number}: correo a pedido enviado por BelIA a ${e.para} desde ${e.buzon} con ${adjuntos.length} adjuntos`,
    );
    return {
      enviado_a: e.para,
      aviso: `Correo enviado a ${e.para} desde ${desde}${e.en_hilo ? (e.hilo_del_cliente ? `, en el hilo «${e.asunto}»` : ', en su hilo') : ''}${conAdjuntos}.`,
    };
  }

  private errorDeOutlook(error: unknown, numero: number): Error {
    if (error instanceof ErrorDeOutlook) {
      this.logger.error(`N° ${numero}: Outlook falló: ${error.message}`);
      return new ServiceUnavailableException(
        error.status === 401 || error.status === 400
          ? `Outlook no aceptó el correo de la N° ${numero} (${error.message.slice(0, 160)}).`
          : `Outlook no respondió bien con la N° ${numero} (${error.status}). Vuelve a intentarlo en un rato.`,
      );
    }
    return error instanceof Error ? error : new Error(String(error));
  }
}
