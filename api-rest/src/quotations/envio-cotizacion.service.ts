import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import chromium from '@sparticuz/chromium';
import { PinoLogger } from 'nestjs-pino';
import puppeteer from 'puppeteer-core';
import { Resend } from 'resend';
import { ClientContactsRepository } from 'src/clients/client-contacts.controller';
import { pctDeAbono } from 'src/companies/abono-para-reservar';
import { CompaniesRepository } from 'src/companies/companies.repository';
import { condicionesDe } from 'src/companies/condiciones-de-la-reserva';
import { marcaDesdeFila } from 'src/marketing/marca';
import { plantillaCampana } from 'src/marketing/plantilla';
import { QuotationFollowupsService } from 'src/quotation-followups/quotation-followups.service';
import type { User } from 'src/users/entities/user.entity';
import { QuotationStatus } from './constants/constants';
import { borradorDeCierre, cuerpoHtmlDeCierre } from './correo-cierre';
import { correoDeCotizacion, reparosDelPortero } from './correo-cotizacion';
import type { AvisoDeCierreDto } from './dto/aviso-de-cierre.dto';
import type { UpdateQuotationDto } from './dto/update-quotation.dto';
import type { Quotation } from './entities/quotation.entity';
import { firmarTokenImpresion, validarTokenImpresion } from './firma-impresion';
import { listaBlancaDeHoja } from './hoja-publica';
import { QuotationsRepository } from './quotations.repository';
import { RevisionDelEnvioService } from './revision-del-envio.service';
import { trasEnviarla } from './seguimiento/proximo';

/** La marca con que la bitácora reconoce un envío de cotización. Se
 *  usa al ESCRIBIR la nota y al CONTAR versiones — cambiarla rompe el
 *  conteo de las notas históricas: no tocar sin migrar los textos. */
/** El único estado que el envío mueve, y a dónde (Felipe, 10-09). */
const ESTADO_ANTES_DE_ENVIAR = QuotationStatus.SOLICITADA;
const ESTADO_TRAS_ENVIAR = QuotationStatus.ENVIADA;

export const MARCA_DE_ENVIO = 'Cotización enviada por correo';
const MARCA_DE_CIERRE = 'Aviso de cierre enviado por correo';

type CotizacionConCliente = Quotation & {
  clients?: { name?: string | null; email?: string | null } | null;
};

/**
 * ENVIAR COTIZACIÓN POR CORREO (doc 13): el correo tipo con el
 * detalle en el cuerpo y el PDF adjunto que genera el MOTOR — un
 * navegador invisible abre la hoja pública de impresión del frontend
 * (la MISMA hoja del visor y del portal) y la imprime. Jamás un
 * segundo diseño de PDF.
 */
@Injectable()
export class EnvioCotizacionService {
  constructor(
    private readonly quotationsRepository: QuotationsRepository,
    private readonly contactos: ClientContactsRepository,
    private readonly companies: CompaniesRepository,
    private readonly followups: QuotationFollowupsService,
    private readonly config: ConfigService,
    private readonly logger: PinoLogger,
    // La revisión antes del envío (doc 13). Opcional solo para las pruebas
    // que arman el servicio a mano; en el motor siempre está.
    @Optional() private readonly revision?: RevisionDelEnvioService,
  ) {
    this.logger.setContext(EnvioCotizacionService.name);
  }

  /** Lo que diría la revisión antes del envío, para la ficha (doc 13). */
  async revisionDelEnvio(quotationId: string, user: User) {
    const { data: q } = await this.quotationsRepository.findOne(quotationId);
    if (!q || q.company_id !== user.company_id) {
      throw new NotFoundException('Cotización no encontrada');
    }
    return this.revision
      ? this.revision.revisar(q, user.company_id)
      : { graves: [], avisos: [] };
  }

  /** El mismo secreto de las bajas de marketing (doc 11). */
  private secreto(): string {
    return (
      this.config.get<string>('MARKETING_BAJA_SECRET') ??
      (this.config.get<string>('RESEND_API_KEY') as string)
    );
  }

  private frontendUrl(): string {
    return (
      this.config.get<string>('FRONTEND_URL') ?? 'https://www.eventi-app.com'
    ).replace(/\/+$/, '');
  }

  /**
   * La puerta pública del navegador invisible: token firmado de corta
   * vida → los datos de la hoja, con la MISMA lista blanca del portal.
   * Token vencido o adulterado = 404 sin pistas.
   */
  async hojaParaImprimir(token: string) {
    const id = validarTokenImpresion(token, this.secreto(), Date.now());
    if (!id) throw new NotFoundException();
    const { data: q } = await this.quotationsRepository.findOne(id);
    if (!q) throw new NotFoundException();
    const { data: empresa } = await this.companies.findOne(q.company_id);
    return {
      quotation: listaBlancaDeHoja(q),
      empresa: {
        name: empresa?.name || '',
        logo_url: empresa?.logo_url || null,
        colors: empresa?.colors || null,
        // El abono para reservar la fecha (migración 160).
        abono_reserva_pct: pctDeAbono(empresa?.abono_reserva_pct),
        // La hoja «Condiciones de la reserva» (migración 252).
        condiciones_reserva: condicionesDe(q, empresa?.condiciones_reserva),
      },
      menu: await this.quotationsRepository.cartaDelCatalogo(q.company_id),
    };
  }

  /**
   * El correo de destino, con la regla de la ficha del negocio: el
   * contacto de la cotización (por vínculo real o por nombre) y su
   * correo; si no hay, el correo del cliente.
   */
  async correoDeDestino(q: CotizacionConCliente): Promise<{
    correo: string | null;
    nombre: string | null;
  }> {
    const nombreContacto = q.contact_name?.trim() || null;
    if (q.client_id && (q.client_contact_id || nombreContacto)) {
      const lista = (await this.contactos.findByClient(
        q.company_id,
        q.client_id,
      )) as { id?: number; name?: string; email?: string }[];
      const contacto =
        lista.find((c) => c.id === q.client_contact_id) ||
        lista.find(
          (c) =>
            (c.name || '').trim().toLowerCase() ===
            nombreContacto?.toLowerCase(),
        );
      const correo = (contacto?.email || '').trim();
      if (correo) {
        return { correo, nombre: contacto?.name || nombreContacto };
      }
    }
    return {
      correo: q.clients?.email?.trim() || null,
      nombre: nombreContacto || q.clients?.name || null,
    };
  }

  /** Imprime la hoja pública con el navegador invisible. También la usa el
   *  envío con BelIA (doc 20 §19): el mismo PDF, jamás otro diseño. */
  async generarPdf(quotationId: string): Promise<Buffer> {
    const token = firmarTokenImpresion(quotationId, this.secreto(), Date.now());
    const url = `${this.frontendUrl()}/imprimir/${token}`;
    // En Railway el binario empaquetado de @sparticuz/chromium; en una
    // máquina de desarrollo, el Chrome local vía PUPPETEER_EXECUTABLE_PATH.
    const rutaLocal = this.config.get<string>('PUPPETEER_EXECUTABLE_PATH');
    const browser = await puppeteer.launch({
      args: rutaLocal
        ? ['--no-sandbox', '--disable-dev-shm-usage']
        : chromium.args,
      executablePath: rutaLocal || (await chromium.executablePath()),
      headless: true,
    });
    try {
      const page = await browser.newPage();
      await page.goto(url, { waitUntil: 'networkidle0', timeout: 45_000 });
      // La hoja pinta .qv-hoja cuando los datos llegaron.
      await page.waitForSelector('.qv-hoja', { timeout: 15_000 });
      // Y la letra de la casa (Inter, en la pieza compartida) debe
      // estar descargada antes de imprimir — sin esto el PDF puede
      // salir con la fuente de respaldo del servidor. CON TOPE
      // (revisión 06-09): si el CDN de fuentes se pega, mejor un PDF
      // con la letra de respaldo a los 10 s que un envío colgado para
      // siempre — era la única espera sin límite del método.
      await Promise.race([
        page.evaluate(() => document.fonts.ready),
        new Promise((resolve) => setTimeout(resolve, 10_000)),
      ]);
      const pdf = await page.pdf({
        format: 'a4',
        printBackground: true,
        margin: { top: '10mm', bottom: '10mm', left: '8mm', right: '8mm' },
      });
      return Buffer.from(pdf);
    } finally {
      await browser.close();
    }
  }

  /** Cotizaciones con un envío EN CURSO (revisión 06-09): el PDF
   *  tarda varios segundos y un reintento del navegador (timeout del
   *  proxy, doble clic) duplicaría el correo al cliente. */
  private readonly enviosEnCurso = new Set<string>();

  /** El circuito completo del botón "Enviar cotización". */
  async enviar(quotationId: string, user: User, saleIgual?: string | null) {
    if (this.enviosEnCurso.has(quotationId)) {
      throw new BadRequestException(
        'Ya hay un envío de esta cotización en curso: espera unos segundos.',
      );
    }
    this.enviosEnCurso.add(quotationId);
    try {
      return await this.enviarDeVerdad(quotationId, user, saleIgual);
    } finally {
      this.enviosEnCurso.delete(quotationId);
    }
  }

  private async enviarDeVerdad(
    quotationId: string,
    user: User,
    saleIgual?: string | null,
  ) {
    const { data: q } = await this.quotationsRepository.findOne(quotationId);
    if (!q || q.company_id !== user.company_id) {
      throw new NotFoundException('Cotización no encontrada');
    }

    const destino = await this.correoDeDestino(q);
    const reparos = reparosDelPortero(q, destino.correo);
    if (reparos.length) {
      throw new BadRequestException(reparos.join(' '));
    }
    // La revisión de lo que lleva (doc 13): un grave frena, salvo que quien
    // envía escriba por qué sale igual (queda en la bitácora).
    const revisada = await this.revision?.revisarParaEnviar(q, user, saleIgual);
    if (revisada?.graves.length) {
      throw new BadRequestException(
        `La revisión antes del envío encontró algo grave: ${revisada.graves.join(' ')}`,
      );
    }

    const { data: filaEmpresa, error: errMarca } = await this.companies.findOne(
      q.company_id,
    );
    if (errMarca && errMarca.code !== 'PGRST116') throw errMarca;
    const marca = marcaDesdeFila(filaEmpresa || {});

    // ¿Qué versión es esta? La bitácora es la memoria: los envíos
    // previos + 1. Del 2 en adelante el correo abre con "hemos
    // actualizado tu cotización". OJO: el ASUNTO es idéntico en todas
    // las versiones (hilo único, decisión de Felipe 05-09) — lo que
    // distingue las versiones es el sello con fecha y hora al pie, y
    // los "..." con que Gmail pliega bloques repetidos son cosmético
    // asumido. Best effort: sin bitácora, sale como primera vez.
    let numeroDeVersion = 1;
    try {
      const previos = await this.followups.findByQuotation(
        user.company_id,
        quotationId,
      );
      numeroDeVersion += (previos || []).filter(
        (f: { tipo?: string | null; note?: string | null }) =>
          f.tipo === 'correo' &&
          // El envío con BelIA firma «A pedido de …: cotización enviada…»
          // (doc 20 §19): también cuenta.
          (f.note || '').toLowerCase().includes(MARCA_DE_ENVIO.toLowerCase()),
      ).length;
    } catch (e) {
      this.logger.error(`no se pudo leer la bitácora: ${String(e)}`);
    }

    this.logger.info(`enviar cotizacion ${quotationId} a ${destino.correo}`);
    const pdf = await this.generarPdf(quotationId);
    const archivo = `Cotizacion_N${String(q.quotation_number)}_${marca.nombre.replace(/[^\p{L}\p{N}]+/gu, '')}.pdf`;

    const { asunto, titulo, cuerpoHtml } = correoDeCotizacion(
      q,
      marca,
      destino.nombre,
      numeroDeVersion,
    );
    // Copia OCULTA al buzón que atiende las respuestas (Felipe, 08-09):
    // así ese buzón guarda la conversación completa —lo que salió y lo
    // que el cliente contesta— sin aparecer en el correo. Oculta a
    // propósito: en copia visible, un "responder a todos" la pondría
    // dos veces (en Para por el Responder-a, y en CC). Si el destino
    // ES ese buzón, no se duplica.
    const copiaOculta =
      marca.replyTo &&
      marca.replyTo.toLowerCase() !== (destino.correo as string).toLowerCase()
        ? [marca.replyTo]
        : [];
    const resend = new Resend(this.config.get<string>('RESEND_API_KEY'));
    const { error } = await resend.emails.send({
      from: `${marca.nombre} <hola@eventi-app.com>`,
      to: [destino.correo as string],
      ...(copiaOculta.length ? { bcc: copiaOculta } : {}),
      subject: asunto,
      html: plantillaCampana({
        marca,
        titulo,
        cuerpoHtml,
        iconosBase: this.frontendUrl(),
      }),
      attachments: [{ filename: archivo, content: pdf.toString('base64') }],
      // Las respuestas van al buzón de la empresa si está configurado;
      // si no, al vendedor que envió.
      ...(marca.replyTo || user.email
        ? { replyTo: marca.replyTo || user.email }
        : {}),
    });
    if (error) throw new BadRequestException(error.message);

    // La anotación en la bitácora de Seguimiento. Si fallara, el
    // correo YA salió: se registra el error, no se rompe el envío.
    try {
      await this.followups.create(user, {
        quotation_id: quotationId,
        note: `${MARCA_DE_ENVIO} a ${destino.correo as string}${
          numeroDeVersion > 1 ? ` (versión ${String(numeroDeVersion)})` : ''
        }, con el PDF adjunto.`,
        tipo: 'correo',
        next_contact_date: trasEnviarla(q) ?? undefined,
      });
    } catch (e) {
      this.logger.error(`bitácora del envío falló: ${String(e)}`);
    }

    // EL ESTADO SE MUEVE SOLO EN LA PRIMERA SALIDA (Felipe, 10-09-2026):
    // una cotización SOLICITADA que se envía pasa a ENVIADA. Cualquier
    // otro estado se respeta — un reenvío es el ajuste de una
    // conversación que ya avanzó y no la devuelve al principio. Va por
    // el repositorio y no por quotations.service.update a propósito: ese
    // camino dispara la CASCADA del plan de pagos, que aquí no toca.
    // Si fallara, el correo YA salió: se anota y no se rompe el envío.
    // Con el estado se sella la FECHA DE ENVÍO, igual que al cambiar el
    // estado a mano (quotations.service.update): de ella cuentan los
    // correos de seguimiento de los días 7 y 14 (migración 51). Sin ella,
    // lo enviado con este botón nunca los recibía (Felipe, 10-10-2026:
    // 19 cotizaciones de Valle del Sol quedaron sin fecha desde el 04-10).
    await this.marcarEnviada(q, user);

    return { enviado_a: destino.correo };
  }

  /** Solicitada pasa a Enviada, con la fecha de envío y la línea del cambio
   *  en el Seguimiento (lo de abajo). Lo usan «Enviar cotización» y el envío
   *  con BelIA (doc 20 §19). Nunca rompe: el correo ya salió. */
  async marcarEnviada(
    q: Pick<Quotation, 'id' | 'quotation_status'>,
    user: User,
  ): Promise<void> {
    const quotationId = q.id;
    if (q.quotation_status === ESTADO_ANTES_DE_ENVIAR) {
      let marcada = false;
      try {
        await this.quotationsRepository.update(
          quotationId,
          {
            quotation_status: ESTADO_TRAS_ENVIAR,
            sent_at: new Date().toISOString(),
          } as unknown as UpdateQuotationDto,
          user.company_id,
        );
        marcada = true;
      } catch (e) {
        this.logger.error(`no se pudo marcar como enviada: ${String(e)}`);
      }
      // El cambio de estado también queda en el Seguimiento, firmado por
      // quien apretó el botón (Felipe, 09-11-2026). No se traga el envío:
      // `registrarCambioDeEstado` registra sus errores y sigue.
      if (marcada) {
        await this.followups.registrarCambioDeEstado(
          user,
          user.company_id,
          quotationId,
          ESTADO_ANTES_DE_ENVIAR,
          ESTADO_TRAS_ENVIAR,
        );
      }
    }
  }

  // ---- El aviso de cierre al rechazar (Felipe, 04-11-2026) ----

  /** La cotización rechazada de la empresa de quien pide, o un error. */
  private async rechazadaDe(quotationId: string, user: User) {
    const { data: q } = await this.quotationsRepository.findOne(quotationId);
    if (!q || q.company_id !== user.company_id) {
      throw new NotFoundException('Cotización no encontrada');
    }
    if (q.quotation_status !== QuotationStatus.RECHAZADA) {
      throw new BadRequestException(
        'El aviso de cierre es solo para cotizaciones rechazadas.',
      );
    }
    return q as CotizacionConCliente;
  }

  /** El borrador que muestra el pop-up: a quién va y el texto fijo,
   *  que la persona puede editar. Sin correo de destino, `para` es null
   *  y la pantalla lo dice en vez de ofrecer el envío. */
  async borradorDelAvisoDeCierre(quotationId: string, user: User) {
    const q = await this.rechazadaDe(quotationId, user);
    const destino = await this.correoDeDestino(q);
    const { data: filaEmpresa } = await this.companies.findOne(q.company_id);
    const marca = marcaDesdeFila(filaEmpresa || {});
    return {
      para: destino.correo,
      ...borradorDeCierre(q, marca, destino.nombre),
    };
  }

  /** Envía el aviso con el texto editado: el mismo remitente, la misma
   *  copia oculta al buzón de respuestas y el mismo «Responder a» que el
   *  correo de la cotización, y lo anota en la bitácora. */
  async enviarAvisoDeCierre(
    quotationId: string,
    user: User,
    texto: AvisoDeCierreDto,
  ) {
    const llave = `cierre:${quotationId}`;
    if (this.enviosEnCurso.has(llave)) {
      throw new BadRequestException(
        'Ya hay un aviso de esta cotización en curso: espera unos segundos.',
      );
    }
    this.enviosEnCurso.add(llave);
    try {
      const q = await this.rechazadaDe(quotationId, user);
      const destino = await this.correoDeDestino(q);
      if (!destino.correo) {
        throw new BadRequestException(
          'El cliente no tiene correo registrado: no se puede avisar.',
        );
      }
      const asunto = texto.asunto.trim();
      const cuerpoHtml = cuerpoHtmlDeCierre(texto.cuerpo);
      if (!asunto || !cuerpoHtml) {
        throw new BadRequestException('El aviso necesita asunto y texto.');
      }
      const { data: filaEmpresa, error: errMarca } =
        await this.companies.findOne(q.company_id);
      if (errMarca && errMarca.code !== 'PGRST116') throw errMarca;
      const marca = marcaDesdeFila(filaEmpresa || {});
      const copiaOculta =
        marca.replyTo &&
        marca.replyTo.toLowerCase() !== destino.correo.toLowerCase()
          ? [marca.replyTo]
          : [];

      this.logger.info(`aviso de cierre ${quotationId} a ${destino.correo}`);
      const resend = new Resend(this.config.get<string>('RESEND_API_KEY'));
      const { error } = await resend.emails.send({
        from: `${marca.nombre} <hola@eventi-app.com>`,
        to: [destino.correo],
        ...(copiaOculta.length ? { bcc: copiaOculta } : {}),
        subject: asunto,
        html: plantillaCampana({
          marca,
          titulo: `Cotización N.º ${String(q.quotation_number)}`,
          cuerpoHtml,
          iconosBase: this.frontendUrl(),
        }),
        ...(marca.replyTo || user.email
          ? { replyTo: marca.replyTo || user.email }
          : {}),
      });
      if (error) throw new BadRequestException(error.message);

      // Si la bitácora fallara, el correo YA salió: se anota el error.
      try {
        await this.followups.create(user, {
          quotation_id: quotationId,
          note: `${MARCA_DE_CIERRE} a ${destino.correo}.`,
          tipo: 'correo',
        });
      } catch (e) {
        this.logger.error(`bitácora del aviso de cierre falló: ${String(e)}`);
      }
      return { enviado_a: destino.correo };
    } finally {
      this.enviosEnCurso.delete(llave);
    }
  }
}
