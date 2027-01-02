import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
  forwardRef,
} from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { CierresDeCabanasService } from 'src/aloha/cierres/cierres.service';
import { nochesDelEvento } from 'src/aloha/cierres/propuesta';
import {
  assertCupo,
  assertDerecho,
  derechosDe,
  tieneDerecho,
  type Derechos,
} from 'src/auth/derechos';
import {
  AlcanceDeRecepcion,
  noLoTrabaja,
  revisarLoQueCotiza,
} from 'src/clients/alcance-de-recepcion';
import { ClientsService } from 'src/clients/clients.service';
import { ordenarPersona } from 'src/clients/nombre-ordenado';
import { pctDeAbono } from 'src/companies/abono-para-reservar';
import { condicionesDe } from 'src/companies/condiciones-de-la-reserva';
import { Company } from 'src/companies/entities/company.entity';
import { ConsultasService } from 'src/consultas/consultas.service';
import { EmailService } from 'src/email/email.service';
import { EmailStructure } from 'src/email/types/index';
import { PaymentStatus } from 'src/payments/constants';
import { CreatePaymentDto } from 'src/payments/dto/create-payment.dto';
import { PaymentTransaction } from 'src/payments/entities/payment.entity';
import { PaymentsService } from 'src/payments/payments.service';
import { saldoDelEvento } from 'src/payments/saldo-del-evento';
import {
  TIPO_CAMBIO_DE_ESTADO,
  etiquetaDelEstado,
} from 'src/quotation-followups/cambio-de-estado';
import { QuotationFollowupsService } from 'src/quotation-followups/quotation-followups.service';
import { RefundsService } from 'src/refunds/refunds.service';
import { UploadFileDto } from 'src/storage/dto/upload-file.dto';
import { StorageService } from 'src/storage/storage.service';
import { User, UserRole } from 'src/users/entities/user.entity';
import { UsersService } from 'src/users/users.service';
import { logSafe } from '../logging/log-safe';
import { getEventDateUtc, inicioDelMesEnChile } from '../utils/dates';
import {
  ACEPTAR_SIN_PLAN_DE_PAGOS,
  EVENTO_REALIZADO_CONGELADO,
  PaymentPlanType,
  QuotationStatus,
  RequestType,
} from './constants/constants';
import { CheckConflictsWithExistingQuotationsDto } from './dto/check-conflicts-with-existing-quotations.dto';
import { CreateQuotationPublicDto } from './dto/create-quotation-public.dto';
import { CreateQuotationDto } from './dto/create-quotation.dto';
import { UpdateQuotationDto } from './dto/update-quotation.dto';
import { QuotationItem } from './entities/quotation.entity';
import { listaBlancaDeHoja } from './hoja-publica';
import { CreateQuotation } from './interfaces/quotations.interface';
import { revisarMontoCerrado } from './monto-cerrado';
import { etiquetaDeOrigen, limpiarOrigen } from './origen-del-lead';
import { PortalReceiptsRepository } from './portal-receipts.controller';
import { QuotationsRepository } from './quotations.repository';
import {
  DeclaredMoney,
  MoneyInput,
  hasMoneyToVerify,
  verifyMoney,
} from './utils/money';
import {
  REEMBOLSO_SOLO_AL_ANULAR,
  disponibleParaReembolsar,
  reembolsoMayorQueLoAbonado,
} from './utils/reembolso-al-anular';

/** Lo que la sesión trae del plan: los derechos y los topes. */
export type DerechosDeLaSesion = {
  derechos?: Derechos['derechos'];
  cotizaciones_mes?: number | null;
  plan?: string | null;
};

/** «2026-12-14» de una fecha guardada (texto ISO o Date). */
const fechaDelDia = (f: unknown): string | null => {
  if (f instanceof Date) return f.toISOString().slice(0, 10);
  return typeof f === 'string' && f ? f.slice(0, 10) : null;
};

const ddmm = (f: string) => `${f.slice(8, 10)}-${f.slice(5, 7)}`;

const dejaDeEstarAceptada = (
  antes: QuotationStatus | null | undefined,
  estado: QuotationStatus | undefined,
) =>
  !!estado &&
  estado !== antes &&
  estado !== QuotationStatus.ACEPTADA &&
  estado !== QuotationStatus.REALIZADA;

@Injectable()
export class QuotationsService {
  constructor(
    private readonly quotationsRepository: QuotationsRepository,
    private readonly refundsService: RefundsService,
    @Inject(forwardRef(() => PaymentsService))
    private readonly paymentsService: PaymentsService,
    private readonly clientsService: ClientsService,
    private readonly emailService: EmailService,
    @Inject(forwardRef(() => UsersService))
    private readonly usersService: UsersService,
    private readonly storageService: StorageService,
    private readonly portalReceiptsRepository: PortalReceiptsRepository,
    private readonly logger: PinoLogger,
    // AL FINAL a propósito: las pruebas arman este servicio por
    // posición — insertarla al medio rompió 34 de una (05-09).
    private readonly consultasService: ConsultasService,
    // Lo que trabaja recepción: requerimientos y cotizaciones de
    // particulares (doc 21). Opcional y al final, por lo mismo: sin ella
    // (las pruebas), recepción sigue con solo requerimientos.
    @Optional() private readonly alcance?: AlcanceDeRecepcion,
    // El Seguimiento, para anotar cada cambio de estado (09-11-2026).
    // Opcional y al final, por lo mismo: las pruebas que no la traen
    // cambian el estado sin anotarlo.
    @Optional() private readonly bitacora?: QuotationFollowupsService,
    // Las cabañas cerradas en Aloha, que se liberan solas (doc 26 §5.2).
    @Optional() private readonly cabanas?: CierresDeCabanasService,
  ) {
    this.logger.setContext(QuotationsService.name);
  }

  // EL CAMBIO DE ESTADO QUEDA EN EL SEGUIMIENTO (Felipe, 09-11-2026): la
  // puerta para los caminos que mueven el estado sin pasar por `update`
  // (el plan de pagos al aceptar). Firma `quien`; sin él, BelIA. Nunca
  // rompe el cambio: `registrarCambioDeEstado` se traga sus errores.
  async anotarCambioDeEstado(
    quien: User | null | undefined,
    companyId: number,
    quotationId: string,
    de: string | null | undefined,
    a: string | null | undefined,
    motivo?: string | null,
  ): Promise<void> {
    await this.bitacora?.registrarCambioDeEstado(
      quien,
      companyId,
      quotationId,
      de,
      a,
      motivo,
    );
  }

  // ---------- FASE 1: LA CUENTA LA HACE LA CASA (27-07-2026) ----------
  // El backend rehace los totales desde los ítems (utils/money.ts, misma
  // fórmula del cotizador) y rechaza el guardado si lo declarado no calza
  // al peso. Una solicitud sin ítems y sin montos pasa igual que siempre.
  private assertMoneyMatches(declared: DeclaredMoney, input: MoneyInput) {
    if (!hasMoneyToVerify(declared, input.items)) return;
    const mismatches = verifyMoney(declared, input);
    if (mismatches.length === 0) return;
    const detalle = mismatches
      .map((m) => `${m.campo}: enviado ${m.enviado}, calculado ${m.calculado}`)
      .join('; ');
    this.logger.error(`Totales rechazados por no calzar: ${detalle}`);
    throw new BadRequestException(
      `Los totales enviados no calzan con los ítems de la cotización (${detalle}). ` +
        'Actualiza la página e intenta guardar de nuevo; si el problema persiste, avisa al administrador.',
    );
  }

  async create(
    createQuotationDto: CreateQuotationDto,
    companyId: number,
    userId: string | undefined,
    // Los derechos de la sesión (paso 3.2, 14-09-2026). Opcional porque
    // el formulario público entra por acá sin sesión: en ese caso el
    // llamador ya resolvió los derechos de la empresa, o no hay tope.
    derechos?: DerechosDeLaSesion,
  ) {
    this.logger.info(
      `create quotation with createQuotationDto ${logSafe(createQuotationDto)}`,
    );

    // FASE 1: verificar la plata antes de cualquier otra cosa.
    this.assertMoneyMatches(
      {
        fixed_value: createQuotationDto.fixed_value || 0,
        value_per_person: createQuotationDto.value_per_person || 0,
        subtotal_amount: createQuotationDto.subtotal_amount || 0,
        discount_percentage: createQuotationDto.discount_percentage || 0,
        discount_amount: createQuotationDto.discount_amount || 0,
        tip_percentage: createQuotationDto.tip_percentage ?? null,
        tip_amount: createQuotationDto.tip_amount || 0,
        total_amount: createQuotationDto.total_amount || 0,
      },
      {
        items: createQuotationDto.items,
        people_count: createQuotationDto.people_count,
        children_count: createQuotationDto.children_count || 0,
        discount_percentage: createQuotationDto.discount_percentage || 0,
        discount_amount: createQuotationDto.discount_amount || 0,
        tip_percentage: createQuotationDto.tip_percentage ?? null,
        monto_cerrado: createQuotationDto.monto_cerrado ?? null,
      },
    );

    // LOS DERECHOS DEL PLAN (paso 3.2, 14-09-2026). Van acá y no más
    // abajo a propósito: el número de cotización se pide con un contador
    // atómico que NO se devuelve, así que rechazar después de pedirlo
    // quemaría un número para siempre.
    if (derechos) {
      if (createQuotationDto.request_type === RequestType.COTIZACION) {
        await this.assertCupoDelMes(companyId, derechos);
      }
      if (createQuotationDto.event_end_date) {
        assertDerecho(derechos.derechos, 'varios_dias');
      }
    }

    // El número lo asigna LA BASE de forma atómica (migración 38): dos
    // creaciones simultáneas reciben números distintos sí o sí, y la
    // restricción única (company_id, quotation_number) lo garantiza
    // incluso si este código cambia. Antes era "último + 1" leído aparte,
    // con carrera conocida (Fase 1 punto 3 del plan de corrección).
    const quotationNumber =
      await this.quotationsRepository.nextQuotationNumber(companyId);
    const defaultItems: QuotationItem = {
      fixed_services: [],
      variable_services: [],
    };

    // This is to keep the event_date as ISO (UTC) string in the database
    // ISO 8601 with UTC offset (+00:00 = UTC), equivalent to 2025-09-24T00:00:00.000Z
    const eventDateUtc = getEventDateUtc(createQuotationDto.event_date);

    // Portal del mandante (migración 48): vincular el mandante escrito
    // con su contacto real, si el nombre calza.
    const clientContactId = await this.quotationsRepository.resolveContactId(
      createQuotationDto.client_id,
      createQuotationDto.contact_name,
    );

    const newQuotation: CreateQuotation = {
      client_id: createQuotationDto.client_id,
      event_type: createQuotationDto.event_type,
      people_count: createQuotationDto.people_count,
      // Niños/adultos y propina (Cotizador 2.0). Van AQUÍ además del DTO:
      // si faltan en el insert, se botan en silencio (bug del 19-07).
      children_count: createQuotationDto.children_count || 0,
      tip_percentage: createQuotationDto.tip_percentage ?? null,
      // El MONTO de la propina, no solo el % (migración 37). Mismo aviso
      // de arriba: si falta aquí, se bota en silencio.
      tip_amount: Math.max(0, Math.round(createQuotationDto.tip_amount || 0)),
      contact_name: createQuotationDto.contact_name || null,
      client_contact_id: clientContactId,
      observations: createQuotationDto.observations,
      // Comentario interno (migración 128). Mismo aviso del 19-07: si
      // falta aquí, el insert lo bota en silencio.
      comentario_interno: createQuotationDto.comentario_interno || null,
      event_date: eventDateUtc,
      // Último día (evento multi-día); null = un solo día. Si esto falta,
      // la creación bota el rango en silencio — no repetir el bug 19-07.
      event_end_date: createQuotationDto.event_end_date
        ? getEventDateUtc(createQuotationDto.event_end_date)
        : null,
      company_id: companyId,
      total_amount: createQuotationDto.total_amount || 0,
      quotation_status: createQuotationDto.quotation_status,
      quotation_number: quotationNumber,
      user_id: userId,
      value_per_person: createQuotationDto.value_per_person || 0,
      fixed_value: createQuotationDto.fixed_value || 0,
      request_type: createQuotationDto.request_type,
      has_contract: createQuotationDto.has_contract || false,
      payment_plan_type: PaymentPlanType.DEFAULT,
      discount_percentage: createQuotationDto.discount_percentage || 0,
      discount_amount: createQuotationDto.discount_amount || 0,
      subtotal_amount: createQuotationDto.subtotal_amount || 0,
      // Monto cerrado (doc 27): mismo aviso, sin él acá el insert lo bota.
      monto_cerrado: createQuotationDto.monto_cerrado ?? null,
      items: createQuotationDto.items || defaultItems,
      // ORIGEN DEL LEAD (migración 110). Va AQUÍ además del DTO por la
      // misma razón que children_count: si falta en el insert, se bota
      // en silencio.
      origen: createQuotationDto.origen ?? null,
      origen_detalle: createQuotationDto.origen_detalle ?? null,
    };
    return this.quotationsRepository.create(newQuotation);
  }

  /**
   * El tope de cotizaciones del mes (plan Cotiza, paso 3.2). Se cuenta por
   * mes CHILENO, que es el que el cliente tiene en la cabeza: una
   * cotización del 31 a las 22:00 pertenece a ese mes, aunque en UTC ya
   * sea el 1 del siguiente.
   */
  private async assertCupoDelMes(
    companyId: number,
    derechos: DerechosDeLaSesion,
  ): Promise<void> {
    if (
      derechos.cotizaciones_mes === null ||
      derechos.cotizaciones_mes === undefined
    ) {
      return; // sin tope: ni siquiera se cuenta
    }
    const usadas = await this.quotationsRepository.contarDesde(
      companyId,
      inicioDelMesEnChile(),
    );
    assertCupo(
      'cotizaciones_mes',
      usadas,
      derechos.cotizaciones_mes,
      derechos.plan,
    );
  }

  async createPublic(
    createQuotationPublicDto: CreateQuotationPublicDto,
    company_id: Company['id'],
    // Los derechos de la empresa dueña del formulario, que el controller
    // resuelve por el id de la dirección: acá no hay sesión (paso 3.2).
    derechosDeLaEmpresa?: Derechos,
  ) {
    this.logger.info(
      `createPublic quotation with createQuotationPublicDto ${logSafe(createQuotationPublicDto)}`,
    );
    // El presupuesto estimado viaja como número y se ANEXA a las
    // observaciones (05-09): una sola fuente, visible en
    // requerimientos y consultas sin tocar la estructura.
    const presupuesto = createQuotationPublicDto.budget_estimate;
    if (presupuesto != null) {
      const linea = `Presupuesto estimado: $${presupuesto.toLocaleString('es-CL')}`;
      createQuotationPublicDto.observations =
        createQuotationPublicDto.observations
          ? `${linea}\n${createQuotationPublicDto.observations}`
          : linea;
    }

    // ORIGEN DEL LEAD (12-09): se calcula ANTES de la bifurcación porque
    // el formulario público termina en uno de DOS lugares —consulta o
    // cotización— y si se anota en uno solo se pierde la mitad. La
    // etiqueta la decide el servidor: lo que venga en `origen` desde el
    // navegador se ignora.
    const origenDetalle = limpiarOrigen(
      createQuotationPublicDto.origen_detalle,
    );
    const origen = etiquetaDeOrigen(origenDetalle);

    // EL EMBUDO DE CONSULTAS (05-09, doc 12): si el tipo de evento
    // tiene brochures configurados, la solicitud NO crea cliente ni
    // cotización — queda como consulta y recibe el brochure al tiro.
    // Sin brochures configurados, todo sigue como siempre.
    // El embudo es de Opera y Crece (paso 3.2, 14-09-2026): una empresa
    // sin ese derecho recibe la misma solicitud, pero como requerimiento
    // normal y sin brochure automático. El formulario público sigue
    // funcionando igual en todos los planes.
    const esConsulta =
      tieneDerecho(derechosDeLaEmpresa?.derechos, 'consultas') &&
      (await this.consultasService.embudoPara(
        company_id,
        createQuotationPublicDto.event_type,
      ));
    if (esConsulta) {
      const consulta = await this.consultasService.registrar(company_id, {
        ...createQuotationPublicDto,
        origen,
        origen_detalle: origenDetalle,
      });
      return { tipo: 'consulta' as const, id: consulta.id };
    }
    // Anti-duplicados (22-07, afinado 05-09): match SOLO por correo —
    // regla de Felipe: la gente cambia de empresa o colegio y conserva
    // su número, así que el teléfono engancharía la solicitud a la
    // organización VIEJA. El correo acompaña a la organización.
    const existingClient = await this.clientsService.findMatch(
      company_id,
      createQuotationPublicDto.email,
      undefined,
    );

    // if not client, create a new one
    let clientId: string;
    if (existingClient) {
      clientId = existingClient.id;
    } else {
      // throw new Error('Client does not exists');
      // "Tus datos" son LA PERSONA (05-09): si viene la empresa o
      // institución, el CLIENTE se nombra por ella y la persona queda
      // como su contacto principal (la garantía de nacimiento del
      // 31-07 usa contact_person). Sin empresa: como siempre.
      const nombreEmpresa = createQuotationPublicDto.company_name?.trim();
      const newClient = await this.clientsService.create(
        {
          client_type: createQuotationPublicDto.client_type,
          email: createQuotationPublicDto.email,
          name: nombreEmpresa || createQuotationPublicDto.name,
          contact_person: createQuotationPublicDto.name,
          phone: createQuotationPublicDto.phone,
        },
        company_id,
      );
      clientId = newClient.id;
    }

    // create a new quotation
    const newQuotation: CreateQuotationDto = {
      client_id: clientId,
      event_type: createQuotationPublicDto.event_type,
      people_count: createQuotationPublicDto.people_count,
      // Niños del evento (audiencias del Cotizador 2.0) y MANDANTE: quien
      // llenó el formulario queda como contacto de ESTA cotización.
      children_count: createQuotationPublicDto.children_count || 0,
      contact_name: ordenarPersona(createQuotationPublicDto.name),
      // Observaciones las ve el cliente (salen en el PDF): desde el
      // 19-10-2026 parten en blanco, sin la marca «[Desde formulario
      // publico]». Lo que escribió el visitante (con su presupuesto) es
      // información para el equipo y va al comentario interno (Felipe:
      // "las observaciones que ve el cliente quedan limpias"). La
      // etiqueta «creada desde link público» no dependía de ese texto:
      // sale de user_id null (RequestsPage).
      observations: '',
      comentario_interno: mensajeDelFormulario(
        createQuotationPublicDto.observations,
      ),
      event_date: createQuotationPublicDto.event_date,
      quotation_status: QuotationStatus.SOLICITADA,
      request_type: RequestType.REQUERIMIENTO,
      origen,
      origen_detalle: origenDetalle ?? undefined,
    };

    // create new quotation
    const newQuotationCreated = await this.create(
      newQuotation,
      company_id,
      undefined,
    );

    if (newQuotationCreated) {
      try {
        // send email to the client who created the quotation
        const portalToken =
          await this.quotationsRepository.findContactPortalToken(
            (newQuotationCreated as { client_contact_id?: number | null })
              .client_contact_id,
          );
        void this.emailService.sendEmail(
          createQuotationPublicDto.email,
          EmailStructure.NEW_PUBLIC_QUOTATION_CLIENT,
          company_id,
          undefined,
          portalToken,
        );

        // get company admin email
        const companyAdmins = await this.usersService.findAll(
          company_id,
          UserRole.ADMINISTRADOR,
        );

        const adminEmails = companyAdmins.map((admin) => admin.email);

        // send email to the company admin, con los datos de la
        // solicitud a la vista (Felipe, 01-09): cliente, personas y
        // evento sin tener que entrar al sistema.
        void this.emailService.sendEmail(
          adminEmails,
          EmailStructure.NEW_PUBLIC_QUOTATION_ADMIN,
          company_id,
          {
            clientName: createQuotationPublicDto.name,
            peopleCount: createQuotationPublicDto.people_count,
            eventType: createQuotationPublicDto.event_type,
            eventDate: createQuotationPublicDto.event_date,
            phone: createQuotationPublicDto.phone,
            email: createQuotationPublicDto.email,
            observations: createQuotationPublicDto.observations,
            // Los dos datos nuevos del formulario (Felipe, 05-09).
            organizacion: createQuotationPublicDto.company_name,
            presupuesto,
          },
        );
      } catch (error) {
        this.logger.error(error);
      }
    }

    return newQuotationCreated;
  }
  async findAll({
    companyId,
    request_type,
    statuses,
    dateRange,
    sort_by,
    sort_order,
    eventDateFrom,
  }: {
    companyId: number;
    request_type?: RequestType;
    statuses?: QuotationStatus[];
    dateRange?: { start_date: Date; end_date: Date };
    sort_by?: 'quotation_number' | 'event_date' | 'status';
    sort_order?: 'asc' | 'desc';
    eventDateFrom?: Date;
  }) {
    this.logger.info(
      `findAll quotations with params ${companyId}, ${request_type}, ${JSON.stringify(statuses)}, ${JSON.stringify(dateRange)}`,
    );
    return this.quotationsRepository.findAll({
      company_id: companyId,
      request_type: request_type,
      statuses: statuses,
      dateRange: dateRange,
      sort_by: sort_by || 'quotation_number',
      sort_order: sort_order || 'asc',
      eventDateFrom: eventDateFrom,
    });
  }

  findOne(id: string) {
    this.logger.info(`findOne quotation with id ${id}`);
    return this.quotationsRepository.findOne(id);
  }

  // Evento REALIZADO: cambia el estado y dispara la encuesta de satisfacción
  // al cliente. La encuesta sale UNA sola vez: survey_sent_at se estampa solo
  // cuando el correo salió bien, y bloquea reenvíos si el evento se re-marca.
  // Destinatario de la correspondencia de una cotización (regla 20-07):
  // 1) el CONTACTO asociado a la cotización, si tiene correo;
  // 2) contacto SIN correo -> NO se envía (null, sin fallback silencioso);
  // 3) cotización sin contacto -> correo del cliente (particulares y
  //    cotizaciones antiguas siguen funcionando como siempre).
  // Regla del 30-07 ("correos a personas y punto"): el destinatario es
  // el MANDANTE vinculado; el correo general de la ficha DEJÓ de ser
  // destino. Persona sin correo = no se envía (mejor silencio que un
  // enlace de portal en una casilla desconocida). La migración 50
  // garantiza que toda cotización tiene su persona.
  private async resolveRecipient(quotation: {
    client_id: string;
    client_contact_id?: number | null;
    contact_name?: string | null;
    clients?: { name: string; email?: string | null };
  }): Promise<{
    email: string;
    name: string;
    portalToken: string | null;
  } | null> {
    const vinculado = await this.quotationsRepository.findContactById(
      quotation.client_contact_id,
    );
    if (vinculado) {
      if (!vinculado.email) return null;
      return {
        email: vinculado.email,
        name: vinculado.name,
        portalToken: vinculado.portal_token || null,
      };
    }
    // Sin vínculo (no debería existir tras la 50): calce por el nombre
    // escrito, último recurso.
    const contactName = (quotation.contact_name || '').trim();
    if (contactName) {
      const { data: contact } =
        await this.quotationsRepository.findContactByName(
          quotation.client_id,
          contactName,
        );
      if (contact?.email) {
        return {
          email: contact.email,
          name: contact.name,
          portalToken:
            (contact as { portal_token?: string | null }).portal_token || null,
        };
      }
    }
    return null;
  }

  /** Token del portal de un contacto (lo usan los correos de pagos). */
  /**
   * El mandante de una cotización, listo para la correspondencia
   * (paso 1 del reordenamiento, 30-07): la plata le escribe a la
   * PERSONA; quien llama decide el respaldo (la ficha) si no hay.
   */
  async mandanteOf(contactId: number | null | undefined): Promise<{
    name: string;
    email: string | null;
    portalToken: string | null;
  } | null> {
    const c = await this.quotationsRepository.findContactById(contactId);
    if (!c) return null;
    return { name: c.name, email: c.email, portalToken: c.portal_token };
  }

  // ESTADO DE LA COSECHA (07-08-2026, diseño de Felipe). La cosecha del
  // mes lista quién pidió cotización ese mes; la máquina sugiere si
  // volvió a pedir lo mismo cruzando empresa + mandante + tipo de
  // evento, y ACÁ se guarda la palabra final de quien vende.
  //
  // Antes se intentó adivinarlo con reglas de distancia entre fechas y
  // se rompía sola: FEPASA parte UN evento en dos cotizaciones (adultos
  // y niños) y la regla las leía como re-cotización; la Iglesia
  // Adventista re-cotizó al día siguiente y la regla lo leía como
  // regreso. Ninguna regla le gana al ojo del vendedor.
  //
  // `estado` null borra la corrección: vuelve a mandar la sugerencia.
  // Se anota además cuándo y quién, para saber si la llamada la hizo
  // uno u otro (migración 62).
  async setHarvestStatus(
    id: string,
    companyId: number,
    userId: string,
    estado?: string | null,
  ) {
    const { data: quotation, error } =
      await this.quotationsRepository.findOne(id);
    if (error) throw error;
    if (!quotation || quotation.company_id !== companyId) {
      throw new Error('Quotation not found');
    }
    await this.quotationsRepository.update(
      id,
      {
        harvest_status: estado ?? null,
        // Cuándo y quién, SIEMPRE: volver a "Automático" también es un
        // toque, y borrar el rastro dejaba la migración 62 sin sentido
        // (revisión del 07-08). La fecha es la del último toque.
        recontacted_at: new Date().toISOString(),
        recontacted_by: userId,
      } as unknown as UpdateQuotationDto,
      companyId,
    );
    return { ok: true, estado: estado ?? null };
  }

  // Espejo de markEventDone: deshace la marca (realizada -> aceptada).
  // Sin correos: la encuesta ya enviada no se puede des-enviar.
  async unmarkEventDone(
    id: string,
    companyId: number,
    // Quien lo hace firma el cambio en el Seguimiento (09-11-2026).
    quien?: User | null,
  ) {
    const { data: quotation, error } =
      await this.quotationsRepository.findOne(id);
    if (error) throw error;
    if (!quotation || quotation.company_id !== companyId) {
      throw new Error('Quotation not found');
    }
    if (quotation.quotation_status !== QuotationStatus.REALIZADA) {
      throw new Error('Only done events can be unmarked');
    }
    await this.quotationsRepository.update(
      id,
      {
        quotation_status: QuotationStatus.ACEPTADA,
      } as unknown as UpdateQuotationDto,
      companyId,
    );
    await this.anotarCambioDeEstado(
      quien,
      companyId,
      id,
      QuotationStatus.REALIZADA,
      QuotationStatus.ACEPTADA,
    );
    return { ok: true };
  }

  async markEventDone(
    id: string,
    companyId: number,
    // Los derechos del plan: deciden si sale la encuesta (paso 3.2).
    derechos?: DerechosDeLaSesion,
    // Quien lo marca firma el cambio en el Seguimiento (09-11-2026).
    quien?: User | null,
  ) {
    const { data: quotation, error } =
      await this.quotationsRepository.findOne(id);
    if (error) throw error;
    if (!quotation || quotation.company_id !== companyId) {
      throw new Error('Quotation not found');
    }
    if (quotation.quotation_status !== QuotationStatus.ACEPTADA) {
      throw new Error('Only accepted events can be marked as done');
    }

    await this.quotationsRepository.update(
      id,
      {
        quotation_status: QuotationStatus.REALIZADA,
      } as unknown as UpdateQuotationDto,
      companyId,
    );
    await this.anotarCambioDeEstado(
      quien,
      companyId,
      id,
      QuotationStatus.ACEPTADA,
      QuotationStatus.REALIZADA,
    );

    const alreadySurveyed = Boolean(
      (quotation as { survey_sent_at?: string | null }).survey_sent_at,
    );
    const recipient = await this.resolveRecipient(quotation);
    // La encuesta de satisfacción es de Opera y Crece (paso 3.2,
    // 14-09-2026). Marcar el evento como realizado lo puede hacer
    // cualquier plan: lo que no sale es el correo al cliente.
    const conEncuestas = tieneDerecho(derechos?.derechos, 'encuestas');
    let surveySent = false;
    if (!alreadySurveyed && recipient && conEncuestas) {
      try {
        await this.emailService.sendEmail(
          recipient.email,
          EmailStructure.CUSTOMER_SATISFACTION_SURVEY,
          {
            clientName: recipient.name,
            companyName: quotation.companies?.name,
            companyId: quotation.company_id,
            quotationId: quotation.id,
          },
          quotation.company_id,
          recipient.portalToken,
        );
        surveySent = true;
        await this.quotationsRepository.update(
          id,
          {
            survey_sent_at: new Date().toISOString(),
          } as unknown as UpdateQuotationDto,
          companyId,
        );
      } catch (emailError) {
        // El estado ya quedó realizado; un correo fallido no lo revierte.
        this.logger.error('Error sending satisfaction survey:', emailError);
      }
    }

    return {
      quotation_status: QuotationStatus.REALIZADA,
      survey_sent: surveySent,
      survey_already_sent: alreadySurveyed,
      // true si hay a quién enviar (contacto de la cotización con correo,
      // o cliente con correo cuando no hay contacto asociado)
      client_has_email: Boolean(recipient),
    };
  }

  /**
   * PORTAL DEL MANDANTE (migración 48, diseño de Felipe 30-07): el
   * enlace secreto es del CONTACTO y muestra TODAS sus cotizaciones —
   * y solo las suyas. Token malo/corto = 404 sin pistas.
   */
  async getPortalData(token: string) {
    if (!token || token.length < 40) {
      throw new NotFoundException();
    }
    const { data: contacto } =
      await this.quotationsRepository.findPortalContact(token);
    const cliente = contacto?.clients;
    if (!contacto || !cliente || !cliente.companies) {
      throw new NotFoundException();
    }
    const companyId = cliente.company_id;
    const empresa = cliente.companies;

    // EL PORTAL DEL MANDANTE es de Gestiona y Cobra (paso 3.2,
    // 14-09-2026). Acá no hay sesión de dónde sacar el plan: la empresa
    // llega por el token del cliente, y con ella se preguntan sus
    // derechos. Si la empresa bajó de plan, el enlace deja de abrir —
    // pero no se borra nada, y vuelve solo si sube de nuevo.
    assertDerecho(derechosDe(empresa).derechos, 'portal');

    const { data: quotations } =
      await this.quotationsRepository.findAllByContact(contacto.id);
    const lista = quotations || [];

    // Cuotas de los eventos confirmados (aceptada/realizada), de una vez.
    const confirmadasIds = lista
      .filter((q) =>
        [QuotationStatus.ACEPTADA, QuotationStatus.REALIZADA].includes(
          q.quotation_status,
        ),
      )
      .map((q) => q.id);
    const { data: payments } = confirmadasIds.length
      ? await this.paymentsService.findAllPaymentsFromQuotation(
          confirmadasIds,
          companyId,
        )
      : { data: [] };
    const refundsMap = await this.refundsService.paidMapByCompany(companyId);
    // Lo cobrado como adicional no es saldo a favor del cliente (doc 14
    // «Pagaron de más», punto 9): la misma cuenta que Post-Venta.
    let adicionales: Record<string, number> = {};
    try {
      adicionales =
        (await this.paymentsService.adicionalesPorEvento(companyId)) ?? {};
    } catch {
      // Sin el mapa, el portal cuenta como antes (sin descontar adicionales).
    }
    // Fase 2b: cuotas con comprobante subido esperando confirmación.
    const enRevisionSet =
      await this.portalReceiptsRepository.pendingPaymentIds(confirmadasIds);

    const hoy = new Date().toISOString().slice(0, 10);
    const cuotasDe = (quotationId: string) =>
      (payments || [])
        .filter((p) => p.quotation_id === quotationId)
        .map((p) => {
          const abonado = (p.payment_transactions || []).reduce(
            (s: number, t: PaymentTransaction) => s + Number(t.amount),
            0,
          );
          const vence = p.due_date ? String(p.due_date).slice(0, 10) : null;
          let estado: string = p.status;
          if (
            estado !== (PaymentStatus.PAGADO as string) &&
            vence &&
            vence < hoy
          ) {
            estado = PaymentStatus.VENCIDO;
          }
          // Fecha real del último pago: el dato de comprobante que el
          // cliente busca en una cuota pagada.
          const pagadaEl =
            estado === (PaymentStatus.PAGADO as string)
              ? (p.payment_transactions || []).reduce(
                  (max: string, t: PaymentTransaction) => {
                    const f = String(t.transaction_date || '').slice(0, 10);
                    return f > max ? f : max;
                  },
                  '',
                ) || null
              : null;
          return {
            id: p.id,
            numero: p.payment_number,
            monto: p.amount,
            vence,
            estado,
            abonado,
            pagadaEl,
            enRevision: enRevisionSet.has(p.id),
          };
        })
        .sort((a, b) => a.numero - b.numero);

    // Encuestas ya respondidas: el portal agradece en vez de invitar.
    const encuestasRespondidas =
      await this.quotationsRepository.answeredSurveys(
        lista
          .filter((q) => q.quotation_status === QuotationStatus.REALIZADA)
          .map((q) => q.id),
      );

    const base = (q: (typeof lista)[number]) => {
      const realizada = q.quotation_status === QuotationStatus.REALIZADA;
      const respondida = realizada && encuestasRespondidas.has(q.id);
      return {
        id: q.id,
        numero: q.quotation_number,
        tipo: q.event_type,
        fecha: q.event_date,
        personas: q.people_count,
        total: q.total_amount,
        estado: q.quotation_status,
        // Eventos realizados invitan a la encuesta desde el portal
        // (misma página pública que ya usa el correo) — solo si aún no
        // fue respondida.
        encuestaPath:
          realizada && !respondida
            ? `/customer-satisfaction-survey/${companyId}/${q.id}`
            : null,
        encuestaRespondida: respondida,
      };
    };

    type ItemConfirmado = ReturnType<typeof base> & {
      cuotas: ReturnType<typeof cuotasDe>;
      pagado: number;
      saldo: number;
    };
    const confirmados: ItemConfirmado[] = [];
    const historial: ItemConfirmado[] = [];
    for (const q of lista) {
      if (
        ![QuotationStatus.ACEPTADA, QuotationStatus.REALIZADA].includes(
          q.quotation_status,
        )
      ) {
        continue;
      }
      const cuotas = cuotasDe(q.id);
      const cuenta = saldoDelEvento({
        total: q.total_amount,
        pagado: cuotas.reduce((s, c) => s + c.abonado, 0),
        reembolsado: Number(refundsMap?.[q.id] || 0),
        adicional: adicionales[q.id] || 0,
      });
      const item = {
        ...base(q),
        cuotas,
        pagado: cuenta.neto,
        saldo: cuenta.saldo,
      };
      // Realizado y saldado = historial (plegado); el resto, arriba.
      if (q.quotation_status === QuotationStatus.REALIZADA && item.saldo <= 0) {
        historial.push(item);
      } else {
        confirmados.push(item);
      }
    }
    const enConversacion = lista
      .filter((q) =>
        [QuotationStatus.ENVIADA, QuotationStatus.EN_NEGOCIACION].includes(
          q.quotation_status,
        ),
      )
      .map(base);

    return {
      empresa: {
        nombre: empresa.name || '',
        tagline: empresa.tagline || null,
        logo_url: empresa.logo_url || null,
        color: empresa.colors?.primary || null,
        datos_cobro: empresa.bank_details || null,
      },
      mandante: {
        nombre: contacto.name,
        clienteEmpresa: cliente.name || null,
      },
      saldoTotal: confirmados.reduce((s, c) => s + c.saldo, 0),
      confirmados,
      enConversacion,
      historial,
    };
  }

  /**
   * La cotización completa para la HOJA del portal (mismo diseño que
   * el visor del equipo). Solo si pertenece al mandante del token.
   * LISTA BLANCA de campos: los costos internos (provisioned_*) y los
   * identificadores de la casa jamás salen por esta puerta.
   */
  async getPortalQuotation(token: string, quotationId: string) {
    if (!token || token.length < 40) {
      throw new NotFoundException();
    }
    const { data: contacto } =
      await this.quotationsRepository.findPortalContact(token);
    const cliente = contacto?.clients;
    if (!contacto || !cliente || !cliente.companies) {
      throw new NotFoundException();
    }
    // Misma puerta pública, mismo candado (paso 3.2, 14-09-2026).
    assertDerecho(derechosDe(cliente.companies).derechos, 'portal');
    const { data: propias } = await this.quotationsRepository.findAllByContact(
      contacto.id,
    );
    if (!(propias || []).some((q) => q.id === quotationId)) {
      throw new NotFoundException();
    }
    const { data: q } = await this.quotationsRepository.findOne(quotationId);
    if (!q) {
      throw new NotFoundException();
    }
    return {
      // La lista blanca compartida con la hoja de impresión (doc 13):
      // los costos internos jamás salen por aquí.
      quotation: listaBlancaDeHoja(q, cliente.name),
      empresa: {
        name: cliente.companies.name,
        logo_url: cliente.companies.logo_url || null,
        colors: cliente.companies.colors || null,
        // El abono para reservar la fecha (migración 160): la hoja lo
        // muestra bajo el TOTAL.
        abono_reserva_pct: pctDeAbono(cliente.companies.abono_reserva_pct),
        // La hoja «Condiciones de la reserva» (migración 252).
        condiciones_reserva: condicionesDe(
          q,
          cliente.companies.condiciones_reserva,
        ),
      },
      // La carta del catálogo: sin ella el portal mostraba la lista
      // plana mientras el documento interno iba por secciones
      // (revisión 06-08). Mismo documento, misma cara para el cliente.
      menu: await this.quotationsRepository.cartaDelCatalogo(q.company_id),
    };
  }

  /**
   * Fase 2b — "Ya transferí": el cliente sube su comprobante desde el
   * portal. Se valida que la cuota sea SUYA (vía el token del
   * mandante), se guarda el archivo en el balde privado, queda
   * PENDIENTE de confirmación y se avisa al equipo por correo.
   */
  async submitPortalReceipt(
    token: string,
    file: Express.Multer.File,
    dto: { payment_id: string; declared_amount: number },
  ) {
    if (!token || token.length < 40) {
      throw new NotFoundException();
    }
    const { data: contacto } =
      await this.quotationsRepository.findPortalContact(token);
    const cliente = contacto?.clients;
    if (!contacto || !cliente) {
      throw new NotFoundException();
    }
    // El "ya transferí" también es del portal (paso 3.2, 14-09-2026).
    assertDerecho(derechosDe(cliente.companies).derechos, 'portal');
    const companyId = cliente.company_id;

    const monto = Math.round(Number(dto.declared_amount));
    if (!Number.isFinite(monto) || monto <= 0) {
      throw new BadRequestException('El monto transferido no es válido');
    }

    // La cuota debe pertenecer a una cotización DE ESTE mandante.
    const { data: quotations } =
      await this.quotationsRepository.findAllByContact(contacto.id);
    const ids = (quotations || []).map((q) => q.id);
    const { data: payments } = ids.length
      ? await this.paymentsService.findAllPaymentsFromQuotation(ids, companyId)
      : { data: [] };
    const cuota = (payments || []).find((p) => p.id === dto.payment_id);
    if (!cuota) {
      throw new NotFoundException();
    }
    // Tope: lo que falta pagar del EVENTO, no de la cuota. Desde las
    // cuotas que se llenan (doc 14, caso 16) lo pagado llena siempre desde
    // la primera cuota, así que un pago puede cubrir más de una.
    const delEvento = (payments || []).filter(
      (p) => p.quotation_id === cuota.quotation_id,
    );
    const pendiente = delEvento.reduce((s, p) => {
      const abonado = (p.payment_transactions || []).reduce(
        (a: number, t: PaymentTransaction) => a + Number(t.amount),
        0,
      );
      // Una cuota pagada en el sistema viejo (sin pagos registrados) no
      // tiene saldo.
      const pagadaPorFuera =
        p.status === (PaymentStatus.PAGADO as string) && abonado === 0;
      return pagadaPorFuera ? s : s + Number(p.amount) - abonado;
    }, 0);
    if (pendiente <= 0) {
      throw new BadRequestException('Este evento ya está pagado');
    }
    if (monto > pendiente) {
      throw new BadRequestException(
        `El monto supera lo que falta pagar del evento ($${pendiente.toLocaleString('es-CL')})`,
      );
    }

    const { url } = await this.storageService.upload(
      {
        kind: 'portal-receipt',
        quotation_id: cuota.quotation_id,
      } as UploadFileDto,
      file,
      companyId,
    );

    await this.portalReceiptsRepository.insert({
      company_id: companyId,
      quotation_id: cuota.quotation_id,
      payment_id: cuota.id,
      client_contact_id: contacto.id,
      file_url: url,
      declared_amount: monto,
    });

    // Aviso al equipo — si el correo falla, el comprobante queda igual.
    try {
      const quotation = (quotations || []).find(
        (q) => q.id === cuota.quotation_id,
      );
      const admins = await this.usersService.findAll(
        companyId,
        UserRole.ADMINISTRADOR,
      );
      const adminEmails = admins.map((a) => a.email);
      if (adminEmails.length) {
        await this.emailService.sendEmail(
          adminEmails,
          EmailStructure.PORTAL_RECEIPT_ADMIN,
          {
            companyName: cliente.companies?.name || 'tu empresa',
            mandante: contacto.name,
            clienteEmpresa: cliente.name || '',
            quotationNumber: quotation?.quotation_number || 0,
            cuotaNumero: cuota.payment_number,
            monto,
          },
          companyId,
        );
      }
    } catch (error) {
      this.logger.error('portal receipt email failed', error);
    }

    return { ok: true, enRevision: true };
  }

  /** La licitación de la que viene esta cotización (decisión 35): la
   *  pantalla lo dice. Desde la decisión 69 (22-10) se edita igual. */
  licitacionDe(id: string, companyId: number) {
    return this.quotationsRepository.licitacionDe(companyId, id);
  }

  /** Lo que un cargo puede cambiar de una cotización (doc 22 §9): solo las
   *  de los tipos de cliente que trabaja, y pasarla a otro cliente, solo a
   *  uno de esos; los requerimientos que siguen siendo requerimientos, de
   *  todos. A recepción, además, lo del doc 21 §2: sin descuento, sin los
   *  estados de operaciones y nunca una aceptada. */
  private async revisarElCambio(
    quotation: {
      request_type?: string | null;
      quotation_status?: string | null;
      discount_percentage?: number | null;
      discount_amount?: number | null;
      total_amount?: number | null;
      clients?: { client_type?: string | null } | null;
    },
    cambio: UpdateQuotationDto,
    companyId: number,
    role: string,
  ): Promise<void> {
    const sesion = { role, company_id: companyId };
    const recepcion = role === (UserRole.RECEPCION as string);
    const pasaACotizacion =
      cambio.request_type !== undefined &&
      cambio.request_type !== RequestType.REQUERIMIENTO;
    const esRequerimiento =
      quotation.request_type === RequestType.REQUERIMIENTO;
    if (esRequerimiento && !pasaACotizacion) return;
    const tipo = quotation.clients?.client_type;
    // Sin la pieza (algunas pruebas), lo de fábrica sin interruptores:
    // recepción no trabaja ningún tipo y los demás cargos, todos.
    if (this.alcance) {
      await this.alcance.exigirQueLaCambie(
        sesion,
        quotation,
        cambio.quotation_status !== undefined &&
          cambio.quotation_status !== quotation.quotation_status,
      );
    } else if (recepcion) throw noLoTrabaja(tipo);
    if (recepcion) {
      if (quotation.quotation_status === QuotationStatus.ACEPTADA) {
        throw new ForbiddenException(
          'Una cotización aceptada se cambia en Post-Venta: es de operaciones.',
        );
      }
      revisarLoQueCotiza(cambio, quotation);
    }
    if (cambio.client_id && this.alcance) {
      await this.alcance.exigirElTipoDelCliente(sesion, cambio.client_id);
    }
  }

  async update(
    id: string,
    updateQuotationDto: UpdateQuotationDto,
    companyId: number,
    // Rol de quien edita. Opcional a propósito: los llamados internos
    // del propio backend (cron de seguimiento, portal de pagos) no
    // tienen rol y no deben quedar bloqueados.
    role?: string,
    // Los derechos del plan, por la misma razón: los llamados internos
    // van sin ellos y no se revisa nada (paso 3.2, 14-09-2026).
    derechos?: DerechosDeLaSesion,
    // Quien cambia el estado firma la línea del Seguimiento (Felipe,
    // 09-11-2026). Sin él (un llamado interno), firma BelIA.
    quien?: User | null,
  ) {
    // Si algo falla después de mover las cabañas, vuelven a su fecha.
    let devolverCabanas: (() => Promise<unknown>) | null = null;
    try {
      // 0. Get quotation
      const { data: quotation, error } =
        await this.quotationsRepository.findOne(id);

      if (error) {
        throw error;
      }

      if (!quotation) {
        throw new Error('Quotation not found');
      }

      // EL CANDADO DEL EVENTO REALIZADO (13-08): ver la regla completa
      // en constants.ts. Esta es LA puerta ancha del sistema —por acá
      // guardan la pestaña Servicios, el cotizador entero, la fecha de
      // la cabecera y el desplegable de estado del tablero—, así que
      // cerrarla acá cierra las cinco de una vez. Va antes que el
      // filtro de rol a propósito: un evento realizado está congelado
      // para todos, incluido el administrador.
      if (quotation.quotation_status === QuotationStatus.REALIZADA) {
        throw new BadRequestException(EVENTO_REALIZADO_CONGELADO);
      }

      // La cotización de una licitación se edita como cualquiera desde la
      // decisión 69 del doc 17 (22-10): se le agrega a mano lo que se
      // subcontrata para cuadrar con la oferta. Antes (decisión 35) era de
      // solo lectura.

      // Recepción trabaja REQUERIMIENTOS, no cotizaciones (12-08,
      // espejo de la regla que ya rige al crear). Una cotización ya
      // nacida no la toca: ahí viven los ítems, los descuentos y la
      // plata. Se comprueba acá y no en el controlador porque el tipo
      // no viaja en el parche — hay que mirar la cotización guardada.
      // Desde el doc 21 (04-11-2026), también las cotizaciones de clientes
      // particulares, sin descuento, sin aceptarlas y sin pasarlas a otro
      // cliente; y pasar a cotización un requerimiento, solo si es de un
      // particular. Desde el doc 22 §9, lo del tipo de cliente vale para
      // cada cargo, con los tipos que trabaja.
      if (role) {
        await this.revisarElCambio(
          quotation,
          updateQuotationDto,
          companyId,
          role,
        );
      }

      // El monto cerrado lo mueve solo administración (doc 27).
      revisarMontoCerrado(
        role,
        updateQuotationDto.monto_cerrado,
        quotation.monto_cerrado,
      );

      // LOS EVENTOS DE VARIOS DÍAS son de Gestiona y Cobra (paso 3.2,
      // 14-09-2026). Se revisa solo si el parche CAMBIA la fecha de
      // término: una empresa que bajó de plan sigue pudiendo editar
      // (y ver) los eventos de varios días que ya tenía, pero no puede
      // convertir uno de un día en uno de varios.
      // OJO con la comparación: update no normaliza fechas (create sí),
      // así que lo guardado viene en ISO y el parche en 'YYYY-MM-DD'.
      if (derechos && updateQuotationDto.event_end_date !== undefined) {
        const nueva = (updateQuotationDto.event_end_date ?? '').slice(0, 10);
        const vieja = String(
          (quotation as { event_end_date?: string | null }).event_end_date ??
            '',
        ).slice(0, 10);
        if (nueva && nueva !== vieja) {
          assertDerecho(derechos.derechos, 'varios_dias');
        }
      }

      // FASE 1: si el parche toca la plata, la cuenta se rehace ANTES de
      // mover pagos o reembolsos. Lo que no viene en el parche conserva su
      // valor guardado (un cambio de estado puro no gatilla nada).
      const d = updateQuotationDto;
      if (
        d.items !== undefined ||
        d.total_amount !== undefined ||
        d.subtotal_amount !== undefined ||
        d.fixed_value !== undefined ||
        d.value_per_person !== undefined ||
        d.discount_percentage !== undefined ||
        d.discount_amount !== undefined ||
        d.tip_percentage !== undefined ||
        d.tip_amount !== undefined ||
        d.monto_cerrado !== undefined ||
        d.people_count !== undefined ||
        d.children_count !== undefined
      ) {
        this.assertMoneyMatches(
          {
            fixed_value:
              d.fixed_value !== undefined
                ? d.fixed_value
                : quotation.fixed_value,
            value_per_person:
              d.value_per_person !== undefined
                ? d.value_per_person
                : quotation.value_per_person,
            subtotal_amount:
              d.subtotal_amount !== undefined
                ? d.subtotal_amount
                : quotation.subtotal_amount,
            discount_percentage:
              d.discount_percentage !== undefined
                ? d.discount_percentage
                : quotation.discount_percentage,
            discount_amount:
              d.discount_amount !== undefined
                ? d.discount_amount
                : quotation.discount_amount,
            tip_percentage:
              d.tip_percentage !== undefined
                ? d.tip_percentage
                : quotation.tip_percentage,
            tip_amount:
              d.tip_amount !== undefined ? d.tip_amount : quotation.tip_amount,
            total_amount:
              d.total_amount !== undefined
                ? d.total_amount
                : quotation.total_amount,
          },
          {
            items: d.items !== undefined ? d.items : quotation.items,
            people_count:
              d.people_count !== undefined
                ? d.people_count
                : quotation.people_count,
            children_count:
              d.children_count !== undefined
                ? d.children_count
                : quotation.children_count,
            discount_percentage:
              d.discount_percentage !== undefined
                ? d.discount_percentage
                : quotation.discount_percentage,
            discount_amount:
              d.discount_amount !== undefined
                ? d.discount_amount
                : quotation.discount_amount,
            tip_percentage:
              d.tip_percentage !== undefined
                ? d.tip_percentage
                : quotation.tip_percentage,
            monto_cerrado:
              d.monto_cerrado !== undefined
                ? d.monto_cerrado
                : quotation.monto_cerrado,
          },
        );
      }

      // GUARDIA DE ESTADOS: abandonar un estado de post-venta (aceptada /
      // realizada / cancelada) hacia uno de pre-venta solo se permite si el
      // evento NO tiene dinero registrado — y en ese caso el plan de pagos
      // se elimina completo, para no dejar cuotas huérfanas en Post-Venta.
      // Con abonos o reembolsos encima, el camino correcto es Anular.
      const PRE_SALE_STATUSES = [
        QuotationStatus.SOLICITADA,
        QuotationStatus.ENVIADA,
        QuotationStatus.EN_NEGOCIACION,
        QuotationStatus.RECHAZADA,
      ];
      const POST_SALE_STATUSES = [
        QuotationStatus.ACEPTADA,
        QuotationStatus.REALIZADA,
        QuotationStatus.CANCELADA,
      ];
      const targetStatus = updateQuotationDto.quotation_status;
      if (
        targetStatus &&
        PRE_SALE_STATUSES.includes(targetStatus) &&
        POST_SALE_STATUSES.includes(quotation.quotation_status)
      ) {
        const { data: planPayments } =
          await this.paymentsService.findAllPaymentsFromQuotation(
            [id],
            companyId,
          );
        const hasMoney = (planPayments || []).some(
          (p) =>
            Number((p as { paid_amount?: number }).paid_amount || 0) > 0 ||
            (p.payment_transactions || []).length > 0,
        );
        if (hasMoney) {
          throw new BadRequestException(
            'Esta cotización tiene pagos registrados: no puede volver a un estado de pre-venta. Si el evento se cayó, usa "Anular evento" en Post-Venta.',
          );
        }
        await this.paymentsService.deletePaymentPlan(id, companyId);
      }

      // NO SE ACEPTA SIN PLAN DE PAGOS (Felipe, 28-10-2026; caso 703): ver
      // la regla en constants.ts. Pasar a "aceptada" desde otro estado exige
      // que el plan ya tenga cuotas; si no, la pantalla tiene que abrir el
      // editor del plan (POST /payments/plan acepta por el repositorio).
      if (
        targetStatus === QuotationStatus.ACEPTADA &&
        quotation.quotation_status !== QuotationStatus.ACEPTADA
      ) {
        const { data: cuotasDelPlan } =
          await this.paymentsService.findAllPaymentsFromQuotation(
            [id],
            companyId,
          );
        if ((cuotasDelPlan || []).length === 0) {
          throw new BadRequestException(ACEPTAR_SIN_PLAN_DE_PAGOS);
        }
      }

      // REEMBOLSO AL ANULAR (20-10-2026, utils/reembolso-al-anular.ts): se
      // valida ANTES de anular y nace DESPUÉS de guardar, para no dejar un
      // evento anulado con un reembolso rechazado. No es columna.
      const reembolsoAlAnular = updateQuotationDto.reembolso_al_anular;
      delete updateQuotationDto.reembolso_al_anular;
      if (reembolsoAlAnular !== undefined) {
        if (
          targetStatus !== QuotationStatus.CANCELADA ||
          quotation.quotation_status !== QuotationStatus.ACEPTADA
        ) {
          throw new BadRequestException(REEMBOLSO_SOLO_AL_ANULAR);
        }
        const { data: cuotas } =
          await this.paymentsService.findAllPaymentsFromQuotation(
            [id],
            companyId,
          );
        const disponible = disponibleParaReembolsar(
          cuotas ?? [],
          await this.refundsService.findByQuotation(companyId, id),
        );
        if (reembolsoAlAnular > disponible) {
          throw new BadRequestException(reembolsoMayorQueLoAbonado(disponible));
        }
      }

      // LAS CABAÑAS SIGUEN A LA FECHA (doc 26 §5.5; Felipe, 13-12-2026):
      // antes de tocar la plata o guardar. Si en los días nuevos no hay
      // espacio, lanza y no cambia nada.
      const movida = await this.moverCabanasConLaFecha(
        companyId,
        id,
        quotation,
        updateQuotationDto,
        quien,
      );

      devolverCabanas = movida?.devolver ?? null;

      // 1. Check quotation status
      // If quotation_states is accepted, handle update payment plan (payments)
      // CUOTAS QUE SE LLENAN (doc 14, Felipe 07-10-2026): si cambia el
      // total de una cotización aceptada, EL PLAN MANTIENE SU FORMA
      // (`PaymentsService.cambiarTotalDelPlan`): al bajar, todas las cuotas
      // bajan en proporción a su monto y lo que no cabe es reembolso; al
      // subir, crecen solo las cuotas por pagar que no han vencido y, sin
      // ninguna, nace una cuota nueva. Después lo pagado se vuelve a
      // repartir desde la primera cuota.
      if (quotation.quotation_status === QuotationStatus.ACEPTADA) {
        // 2.1 If new total_amount is less than previous one, check if discount if possible or create a refund
        if (
          updateQuotationDto.total_amount &&
          updateQuotationDto.total_amount < quotation.total_amount
        ) {
          // get amount to reduce from the quotation
          const amountToReduce =
            quotation.total_amount - updateQuotationDto.total_amount;

          // Antes se descontaba desde la última cuota hacia atrás y una
          // cuota vaciada quedaba en $0 (la 506).
          const { reembolso } = await this.paymentsService.cambiarTotalDelPlan(
            id,
            -amountToReduce,
            companyId,
          );
          if (reembolso > 0) {
            await this.refundsService.create({
              amount: reembolso,
              quotation_id: id,
            });
          }
        }

        // 2.2 If new total_amount is greater thant previous one, update payments
        if (
          updateQuotationDto.total_amount &&
          updateQuotationDto.total_amount > quotation.total_amount
        ) {
          let amountToCharge =
            updateQuotationDto.total_amount - quotation.total_amount;

          // TAREA #42 — compensación: antes de crear deuda nueva, consumir
          // los reembolsos PENDIENTES (no pagados) de esta cotización, del
          // más antiguo al más nuevo. Si el reembolso cubre toda la
          // diferencia, solo se achica (o se elimina si queda en 0) y no
          // nace deuda. Así nunca conviven "te debo" y "me debes".
          // Los reembolsos YA PAGADOS no se tocan: esa plata ya salió.
          const pendingRefunds =
            (await this.refundsService.findPendingByQuotation(id)) as {
              id: string;
              amount: number;
            }[];

          for (const refund of pendingRefunds) {
            if (amountToCharge <= 0) break;

            if (refund.amount > amountToCharge) {
              // The refund covers the whole new debt: shrink it and stop
              await this.refundsService.updateAmount(
                refund.id,
                refund.amount - amountToCharge,
              );
              amountToCharge = 0;
            } else {
              // The refund is fully consumed by the new debt: remove it
              await this.refundsService.remove(refund.id);
              amountToCharge = amountToCharge - refund.amount;
            }
          }

          // Crecen las cuotas por pagar que NO han vencido (opción B de
          // Felipe: lo nuevo nunca nace vencido); sin ninguna, cuota nueva.
          // UNA SOLA BASE (revisión del 11-12-2026, falla 2): el plan sigue
          // al total. Lo que el alza se comió de un reembolso pendiente
          // vuelve a las cuotas (`consumido`): las cuotas crecen igual, salvo
          // lo que ya traían adentro de una rebaja antigua.
          const alza = updateQuotationDto.total_amount - quotation.total_amount;
          const consumido = alza - amountToCharge;
          const { cuotaNueva } = await this.paymentsService.cambiarTotalDelPlan(
            id,
            alza,
            companyId,
            ...(consumido > 0 ? [{ consumido }] : []),
          );
          if (cuotaNueva > 0) {
            const newPayment: CreatePaymentDto = {
              quotation_id: id,
              amount: cuotaNueva,
              notes: 'Pago creado por diferencia de total_amount',
            };
            await this.paymentsService.createPayment(newPayment, companyId);
            // La cuota nueva se llena con lo que de verdad es de las cuotas
            // (nunca con un adicional ni con lo devuelto), contra el total
            // nuevo, que todavía no se guarda.
            await this.paymentsService.rellenarCuotas(
              id,
              companyId,
              updateQuotationDto.total_amount,
            );
          }
        }
      }

      try {
        // if quotation is not enviada, and new status is enviada, send email to the client
        if (
          quotation.quotation_status !== QuotationStatus.ENVIADA &&
          updateQuotationDto.quotation_status === QuotationStatus.ENVIADA
        ) {
          // La correspondencia sigue a la persona de la cotización (misma
          // regla que la encuesta); sin destinatario, no se envía.
          const sentRecipient = await this.resolveRecipient(quotation);
          if (sentRecipient) {
            void this.emailService.sendEmail(
              sentRecipient.email,
              EmailStructure.QUOTATION_IS_SENT,
              {
                clientName: sentRecipient.name,
                companyName: quotation.companies.name,
                quotationNumber: quotation.quotation_number,
              },
              companyId,
              sentRecipient.portalToken,
            );
          }
        }
      } catch (error) {
        // Do not throw error, just log it
        this.logger.error(error);
      }

      // Portal del mandante (migración 48): si viene mandante escrito,
      // se vincula con su contacto real del cliente (calce por nombre).
      if (updateQuotationDto.contact_name !== undefined) {
        const contactId = await this.quotationsRepository.resolveContactId(
          quotation.client_id,
          updateQuotationDto.contact_name,
        );
        (
          updateQuotationDto as unknown as {
            client_contact_id?: number | null;
          }
        ).client_contact_id = contactId;
      }

      // Seguimiento comercial (migración 51): al pasar a "enviada" se
      // sella la fecha de envío — de ella cuentan los días 7 y 14.
      if (
        updateQuotationDto.quotation_status === QuotationStatus.ENVIADA &&
        quotation.quotation_status !== QuotationStatus.ENVIADA
      ) {
        (updateQuotationDto as unknown as { sent_at?: string }).sent_at =
          new Date().toISOString();
      }

      // update quotation
      const guardada = await this.quotationsRepository.update(
        id,
        updateQuotationDto,
        companyId,
      );
      devolverCabanas = null;
      // EL CAMBIO DE ESTADO QUEDA EN EL SEGUIMIENTO (Felipe, 09-11-2026):
      // «Cambió el estado de Enviada a Rechazada. Motivo: Precio.», firmado
      // por quien lo hizo. No cuenta como gestión en el semáforo.
      if (targetStatus && targetStatus !== quotation.quotation_status) {
        await this.anotarCambioDeEstado(
          quien,
          companyId,
          id,
          quotation.quotation_status,
          targetStatus,
          updateQuotationDto.loss_reason,
        );
      }
      // AL ACEPTAR, LOS COMPROMISOS DE LA VENTA SE CIERRAN (28-10-2026; ver
      // `QuotationsRepository.cerrarCompromisosDeLaVenta`). Si falla, la
      // aceptación ya quedó: se registra y el «Listo» sigue a mano.
      if (
        targetStatus === QuotationStatus.ACEPTADA &&
        quotation.quotation_status !== QuotationStatus.ACEPTADA
      ) {
        await this.quotationsRepository
          .cerrarCompromisosDeLaVenta(id, companyId)
          .catch((e: unknown) =>
            this.logger.error(
              { err: e, quotationId: id },
              'No se pudieron cerrar los compromisos de la venta',
            ),
          );
      }
      if (reembolsoAlAnular) {
        await this.refundsService.create({
          amount: reembolsoAlAnular,
          quotation_id: id,
        });
      }
      // AL ANULAR, LO PAGADO ES EL 100% (Felipe, 22-10-2026; doc 14): el
      // plan se cierra en lo pagado y no queda nada por cobrar. Si falla,
      // la anulación ya quedó: se registra y se puede cerrar a mano.
      if (
        targetStatus === QuotationStatus.CANCELADA &&
        quotation.quotation_status === QuotationStatus.ACEPTADA
      ) {
        try {
          await this.paymentsService.cerrarPlanAlAnular(id, companyId);
        } catch (e) {
          this.logger.error(
            { err: e, quotationId: id },
            'No se pudo cerrar el plan de pagos al anular',
          );
        }
      }
      await this.liberarCabanasSiCorresponde(
        companyId,
        id,
        quotation.quotation_status,
        targetStatus,
      );
      if (movida) await this.anotarCabanas(companyId, id, movida.nota);
      return guardada;
      // 3. If quotation_status is not accepted, update quotation
    } catch (error) {
      await devolverCabanas?.().catch((e: unknown) =>
        this.logger.error({ err: e, quotationId: id }, 'cabañas sin devolver'),
      );
      this.logger.error(error);
      throw error;
    }
  }

  /** LAS CABAÑAS SIGUEN A LA FECHA (doc 26 §5.5; Felipe, 13-12-2026): si
   *  cambian los días de un evento con cabañas cerradas en Aloha, se toman
   *  en los días nuevos y se sueltan las de antes. Devuelve la nota para el
   *  Seguimiento y cómo devolverlas, o null si no había nada que mover. */
  private async moverCabanasConLaFecha(
    companyId: number,
    id: string,
    antes: {
      quotation_status?: QuotationStatus | null;
      event_date?: unknown;
      event_end_date?: unknown;
    },
    cambio: UpdateQuotationDto,
    quien?: User | null,
  ): Promise<{ nota: string; devolver: () => Promise<unknown> } | null> {
    const { event_date, event_end_date } = cambio;
    if (
      !this.cabanas ||
      (event_date === undefined && event_end_date === undefined) ||
      dejaDeEstarAceptada(antes.quotation_status, cambio.quotation_status)
    )
      return null;
    const inicio = fechaDelDia(antes.event_date);
    const fin = fechaDelDia(antes.event_end_date);
    const hoy = nochesDelEvento(inicio, fin);
    const nuevas = nochesDelEvento(
      event_date === undefined ? inicio : fechaDelDia(event_date),
      event_end_date === undefined ? fin : fechaDelDia(event_end_date),
    );
    if (
      !nuevas ||
      (hoy?.llegada === nuevas.llegada && hoy?.salida === nuevas.salida)
    )
      return null;
    const r = await this.cabanas.mover(
      companyId,
      id,
      nuevas,
      quien?.id ?? null,
    );
    if (!r) return null;
    const nota =
      `Cambió la fecha: ${r.cerradas.length} cabañas de Aloha quedaron tomadas ` +
      `del ${ddmm(r.ahora.llegada)} al ${ddmm(r.ahora.salida)} ` +
      `(${r.cerradas.join(', ')}); antes, del ${ddmm(r.antes.llegada)} al ${ddmm(r.antes.salida)}.` +
      (r.sinLiberar.length
        ? ` Aloha no soltó ${r.sinLiberar.join(', ')} de la fecha anterior: libéralas a mano.`
        : '');
    const cabanas = this.cabanas;
    return {
      nota,
      devolver: () => cabanas.mover(companyId, id, r.antes, quien?.id ?? null),
    };
  }

  /** LAS CABAÑAS SE LIBERAN SOLAS (doc 26 §5.2; Felipe, 01-12-2026): si
   *  la cotización deja de estar aceptada (se anula o vuelve atrás), Eventia
   *  cancela en Aloha las cabañas que cerró y lo anota en el Seguimiento.
   *  Sin cabañas cerradas no hace nada; si Aloha falla, el cambio ya quedó y
   *  la nota lo dice. */
  private async liberarCabanasSiCorresponde(
    companyId: number,
    id: string,
    antes: QuotationStatus | null | undefined,
    estado: QuotationStatus | undefined,
  ) {
    if (!this.cabanas || !estado || !dejaDeEstarAceptada(antes, estado)) return;
    const r = await this.cabanas.liberarSolas(companyId, id);
    if (!r) return;
    await this.anotarCabanas(
      companyId,
      id,
      `Se liberaron ${r.liberadas.length} cabañas en Aloha porque pasó a ${etiquetaDelEstado(estado)}` +
        (r.liberadas.length ? ` (${r.liberadas.join(', ')}).` : '.') +
        (r.fallidas
          ? ` Aloha no respondió en ${r.fallidas}: libéralas a mano.`
          : ''),
    );
  }

  private async anotarCabanas(companyId: number, id: string, note: string) {
    await this.bitacora
      ?.crearComoBelia(companyId, {
        quotation_id: id,
        note,
        tipo: TIPO_CAMBIO_DE_ESTADO,
        next_contact_date: null,
      })
      .catch((e: unknown) =>
        this.logger.warn({ err: e, quotationId: id }, 'nota de cabañas'),
      );
  }

  async remove(id: string, companyId: number, role?: string) {
    // El candado también tapa el borrado (13-08). La guardia que ya
    // existía (assertDeletable) solo cuenta pagos, reembolsos y
    // encuestas respondidas: un evento realizado pagado al contado y
    // sin encuesta se borraba sin resistencia, arrastrando en cascada
    // documentos, seguimiento, cocina, insumos y recursos.
    const { data: quotation, error } =
      await this.quotationsRepository.findOne(id);
    // findOne usa .single(), así que un id inexistente vuelve como error
    // (PGRST116) y no como null. Eso NO es asunto del candado: se deja
    // seguir para que el repositorio conteste lo de siempre. Cualquier
    // otro fallo de lectura sí frena: si no puedo saber si el evento
    // está realizado, no lo borro.
    if (error && error.code !== 'PGRST116') throw error;
    // Espejo del candado de crear y editar (14-09-2026): recepción
    // registra y borra requerimientos, no cotizaciones formales.
    if (
      role === UserRole.RECEPCION &&
      quotation &&
      quotation.request_type !== RequestType.REQUERIMIENTO
    ) {
      throw new ForbiddenException(
        'Recepción puede borrar requerimientos, no cotizaciones.',
      );
    }
    // Una cotización de un tipo de cliente que su cargo no trabaja, tampoco
    // (doc 22 §9).
    if (
      role &&
      this.alcance &&
      quotation &&
      quotation.company_id === companyId &&
      quotation.request_type !== RequestType.REQUERIMIENTO
    ) {
      await this.alcance.exigirQueLaCambie(
        { role, company_id: companyId },
        quotation,
        true,
      );
    }
    if (
      quotation &&
      quotation.company_id === companyId &&
      quotation.quotation_status === QuotationStatus.REALIZADA
    ) {
      throw new BadRequestException(EVENTO_REALIZADO_CONGELADO);
    }
    return this.quotationsRepository.remove(id, companyId);
  }

  async checkConflictsWithExistingQuotations(
    params: CheckConflictsWithExistingQuotationsDto,
    companyId: Company['id'],
  ): Promise<{ has_conflicts: boolean }> {
    this.logger.info(
      `checkConflictsWithExistingQuotations with params ${JSON.stringify(params)}`,
    );
    try {
      // Choque por RANGO de fechas: un evento multi-día choca con cualquier
      // otro cuyo rango se tope (evento sin "hasta" = un solo día).
      const myStart = new Date(getEventDateUtc(params.event_date)).getTime();
      const myEnd = new Date(
        getEventDateUtc(params.event_end_date || params.event_date),
      ).getTime();

      const data = await this.quotationsRepository.findAll({
        company_id: companyId,
        statuses: [
          QuotationStatus.SOLICITADA,
          QuotationStatus.ENVIADA,
          QuotationStatus.EN_NEGOCIACION,
          QuotationStatus.ACEPTADA,
        ],
      });

      const has_conflicts = data.some((q) => {
        // La que se está editando no choca consigo misma (Felipe, 18-08).
        if (params.exclude_id && String(q.id) === params.exclude_id)
          return false;
        if (!q.event_date) return false;
        const qStart = new Date(q.event_date).getTime();
        const qEnd = q.event_end_date
          ? new Date(q.event_end_date).getTime()
          : qStart;
        return qStart <= myEnd && myStart <= qEnd;
      });

      return { has_conflicts };
    } catch (error) {
      this.logger.error(error);
      throw error;
    }
  }
}

/**
 * Lo que el visitante escribió en el formulario público (y el presupuesto
 * que el servicio le antepone), listo para el comentario interno. Sin nada
 * escrito queda vacío: un rótulo solo no le dice nada al equipo.
 */
export const mensajeDelFormulario = (
  mensaje: string | null | undefined,
): string | null => {
  const limpio = mensaje?.trim();
  return limpio
    ? `Mensaje del cliente en el formulario público:\n${limpio}`
    : null;
};
