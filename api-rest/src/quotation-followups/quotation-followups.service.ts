import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { Company } from 'src/companies/entities/company.entity';
import { QuotationStatus } from 'src/quotations/constants/constants';
import { User } from 'src/users/entities/user.entity';
import {
  EL_CAMBIO_DE_ESTADO_NO_SE_EDITA,
  TIPO_CAMBIO_DE_ESTADO,
  esGestion,
  notaDeCambioDeEstado,
} from './cambio-de-estado';
import { CreateQuotationFollowupDto } from './dto/create-quotation-followup.dto';
import { UpdateQuotationFollowupDto } from './dto/update-quotation-followup.dto';
import { QuotationFollowupsRepository } from './quotation-followups.repository';
import { CreateFollowupPayload, UpdateFollowupPayload } from './types';

/** Lo que anota la IA: sin sesión detrás, la empresa la pone quien llama. */
type NotaDeLaIA = Pick<
  CreateFollowupPayload,
  'quotation_id' | 'note' | 'tipo' | 'next_contact_date'
>;

// El semáforo solo lee la bitácora de lo vivo (Felipe, 28-10-2026): las
// cotizaciones en curso y los eventos vigentes. Lo de las rechazadas,
// realizadas y anuladas se ve al abrir su Seguimiento (findByQuotation);
// en el tablero de Post-Venta, una fecha anotada en un realizado o en un
// anulado ya no lo marca (las cuotas vencidas siguen en «Vencidos»). Todo
// evento vendido termina realizado con todas sus notas: leerlas también
// haría crecer esta lista para siempre.
/** «felipe@valledelsolquillon.cl» → «Felipe»: el nombre cuando el perfil
 *  no trae uno (como lo muestra el Seguimiento, `nombreDeAutor`). */
const nombreDelCorreo = (correo?: string | null): string | null => {
  const base = (correo ?? '').split('@')[0].trim();
  return base ? base.charAt(0).toUpperCase() + base.slice(1) : null;
};

/** «Cotización generada…» → «cotización generada…», para que siga a «A
 *  pedido de X:». Una sigla («N°», «IA») queda como está. */
const conMinuscula = (texto: string): string =>
  /^\p{Lu}\p{Ll}/u.test(texto)
    ? texto.charAt(0).toLowerCase() + texto.slice(1)
    : texto;

const ESTADOS_DEL_SEMAFORO = [
  QuotationStatus.SOLICITADA,
  QuotationStatus.ENVIADA,
  QuotationStatus.EN_NEGOCIACION,
  QuotationStatus.ACEPTADA,
];

// Bitácora comercial (03-08): reglas de negocio del hilo de seguimiento.
// Dos candados fijos: la empresa sale de la sesión (nunca del body) y
// una nota solo la edita/elimina quien la escribió.
@Injectable()
export class QuotationFollowupsService {
  constructor(
    private readonly followupsRepository: QuotationFollowupsRepository,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(QuotationFollowupsService.name);
  }

  // Semáforo de la lista: por cada cotización viva (ESTADOS_DEL_SEMAFORO),
  // cuándo fue la última nota y el próximo contacto DE ESA nota (no el
  // más próximo de todas: la última palabra escrita es la que manda).
  async mapByCompany(companyId: Company['id']) {
    this.logger.info(`mapByCompany followups company ${companyId}`);
    try {
      const rows = await this.followupsRepository.findMapRows(
        companyId,
        ESTADOS_DEL_SEMAFORO,
      );
      // Las filas llegan de la más nueva a la más vieja: la primera
      // aparición de cada cotización ES su última nota.
      //
      // El COMPROMISO va aparte (07-08): no siempre vive en la última
      // nota. En Post-Venta se anota sin fecha la mayoría de las veces,
      // así que el pendiente puede estar tres notas más atrás: manda la
      // nota más nueva QUE TENGA FECHA, y si esa ya se dio por cumplida
      // («Listo»), no queda nada vivo. Las anteriores quedaron resueltas
      // por ella. Hasta el 28-10-2026 se buscaba la más nueva SIN cumplir,
      // y cada «Listo» hacía aparecer la anterior, nota por nota (Felipe:
      // "pincho listo y se corre hacia abajo").
      const conFecha = new Set<string>();
      const map: Record<
        string,
        {
          last_at: string;
          next_contact_date: string | null;
          next_contact_done_at: string | null;
        }
      > = {};
      for (const row of rows) {
        // El cambio de estado no es una gestión (Felipe, 09-11-2026): no
        // mueve «Sin gestión N d» ni el compromiso (`cambio-de-estado.ts`).
        if (!esGestion(row)) continue;
        if (!map[row.quotation_id]) {
          map[row.quotation_id] = {
            last_at: row.created_at,
            next_contact_date: null,
            next_contact_done_at: null,
          };
        }
        if (!row.next_contact_date || conFecha.has(row.quotation_id)) continue;
        conFecha.add(row.quotation_id);
        if (!row.next_contact_done_at) {
          map[row.quotation_id].next_contact_date = row.next_contact_date;
        }
      }
      return map;
    } catch (error) {
      this.logger.error(error);
      throw error;
    }
  }

  async findByQuotation(companyId: Company['id'], quotationId: string) {
    this.logger.info(`findByQuotation followups ${quotationId}`);
    try {
      return await this.followupsRepository.findByQuotation(
        companyId,
        quotationId,
      );
    } catch (error) {
      this.logger.error(error);
      throw error;
    }
  }

  async create(user: User, dto: CreateQuotationFollowupDto) {
    this.logger.info(
      `create followup for quotation ${dto.quotation_id} company ${user.company_id}`,
    );
    try {
      // El @IsNotEmpty del DTO deja pasar "   ": el trim decide acá.
      const note = dto.note.trim();
      if (!note) {
        throw new BadRequestException('La nota no puede estar vacía');
      }
      // Candado de empresa ANTES de insertar: la cotización debe ser
      // de la empresa de la sesión.
      const quotation = await this.followupsRepository.findOwnedQuotation(
        user.company_id,
        dto.quotation_id,
      );
      if (!quotation) {
        throw new ForbiddenException('La cotización no pertenece a tu empresa');
      }
      const payload: CreateFollowupPayload = {
        quotation_id: dto.quotation_id,
        company_id: user.company_id,
        // `user.id`, NO `user.user_id`: el guardián de sesión adjunta
        // { id, company_id, role, email } y nunca un user_id. El tipo
        // User lo declara, así que TypeScript no avisaba y se venía
        // guardando `undefined` → null en todas las notas (medido el
        // 07-08: 38 de 38). Con el autor en null, assertAuthor comparaba
        // null contra el id de la sesión y devolvía 403 a TODOS: nadie
        // podía editar ni borrar ni su propia nota.
        author_user_id: user.id,
        // Nombre CONGELADO al escribir: si el usuario cambia de nombre
        // (o se va), la bitácora conserva quién firmó cada nota.
        author_name: user.full_name || user.email,
        note,
        tipo: dto.tipo ?? null,
        next_contact_date: dto.next_contact_date ?? null,
      };
      return await this.followupsRepository.create(payload);
    } catch (error) {
      this.logger.error(error);
      throw error;
    }
  }

  // Una línea firmada «Asistente», sin sesión detrás: es la firma de las
  // rutinas de correo de la empresa, que no son de Eventia (Felipe,
  // 04-11-2026: «eso es aparte»). Desde ese día el motor no la usa: lo que
  // escribe la IA de Eventia lo firma BelIA (`crearComoBelia`). Sin autor,
  // así que nadie la edita ni la borra (la historia no se reescribe). La
  // empresa la pone quien llama, nunca un body, y el candado de empresa
  // sigue: la cotización tiene que ser de ella.
  async crearComoAsistente(companyId: Company['id'], p: NotaDeLaIA) {
    return this.crearSinSesion(companyId, 'Asistente', p);
  }

  // Lo que anota BelIA, la ventanilla de chat (doc 20): las mismas reglas,
  // pero firmada «BelIA», que en el Seguimiento sale con su carita y no con
  // el robot (Felipe, 04-11-2026). Quién lo pidió va en el texto.
  async crearComoBelia(companyId: Company['id'], p: NotaDeLaIA) {
    return this.crearSinSesion(companyId, 'BelIA', p);
  }

  // Lo que deja un botón con IA que alguien apretó («✨ Crear con IA», el
  // armado de una postulación): firmado «BelIA» y con «A pedido de …» al
  // comienzo, como las notas de la ventanilla (Felipe, 04-11-2026: «si
  // alguien aprieta ... debería ser BelIA quien firma»). Los correos siguen
  // con el Asistente (crearComoAsistente): «los correos dejémoslo así».
  async crearComoBeliaAPedidoDe(
    user: User,
    p: NotaDeLaIA,
    // De dónde salió cuando no la pidió una persona (doc 28 §32).
    sinPersona = 'A pedido del equipo',
  ) {
    const nombre =
      (user.id
        ? await this.followupsRepository
            .nombreDeLaPersona(user.company_id, user.id)
            .catch(() => null)
        : null) ?? nombreDelCorreo(user.email);
    const quien = nombre ? `A pedido de ${nombre}` : sinPersona;
    return this.crearSinSesion(user.company_id, 'BelIA', {
      ...p,
      note: `${quien}: ${conMinuscula(p.note.trim())}`,
    });
  }

  // EL CAMBIO DE ESTADO QUEDA EN EL SEGUIMIENTO (Felipe, 09-11-2026;
  // `cambio-de-estado.ts`): «Cambió el estado de Enviada a En Negociación.»,
  // firmado por quien movió la cotización. Sin sesión (lo hizo Eventia
  // sola, como la licitación ganada que se acepta sola), firma BelIA. Lo
  // llaman los cuatro caminos que mueven el estado: `QuotationsService
  // .update`, marcar realizado y volver a aceptada, el plan de pagos al
  // aceptar y «Enviar cotización». Si falla, el estado ya cambió: se
  // registra el error y no se rompe nada.
  async registrarCambioDeEstado(
    quien: User | null | undefined,
    companyId: Company['id'],
    quotationId: string,
    de: string | null | undefined,
    a: string | null | undefined,
    motivo?: string | null,
  ): Promise<void> {
    if (!de || !a || de === a) return;
    const note = notaDeCambioDeEstado(de, a, motivo);
    try {
      if (!quien?.id) {
        await this.crearSinSesion(companyId, 'BelIA', {
          quotation_id: quotationId,
          note,
          tipo: TIPO_CAMBIO_DE_ESTADO,
          next_contact_date: null,
        });
        return;
      }
      const quotation = await this.followupsRepository.findOwnedQuotation(
        companyId,
        quotationId,
      );
      if (!quotation) return;
      await this.followupsRepository.create({
        quotation_id: quotationId,
        company_id: companyId,
        // `quien.id` y el nombre congelado, igual que `create`.
        author_user_id: quien.id,
        author_name: quien.full_name || quien.email,
        note,
        tipo: TIPO_CAMBIO_DE_ESTADO,
        next_contact_date: null,
      });
    } catch (error) {
      this.logger.error(
        { err: error, quotationId, de, a },
        'No se pudo anotar el cambio de estado en el Seguimiento',
      );
    }
  }

  private async crearSinSesion(
    companyId: Company['id'],
    autor: 'Asistente' | 'BelIA',
    p: NotaDeLaIA,
  ) {
    this.logger.info(
      `create followup (${autor}) for quotation ${p.quotation_id} company ${companyId}`,
    );
    const note = p.note.trim();
    if (!note) {
      throw new BadRequestException('La nota no puede estar vacía');
    }
    const quotation = await this.followupsRepository.findOwnedQuotation(
      companyId,
      p.quotation_id,
    );
    if (!quotation) {
      throw new ForbiddenException('La cotización no pertenece a tu empresa');
    }
    return this.followupsRepository.create({
      quotation_id: p.quotation_id,
      company_id: companyId,
      author_user_id: null,
      author_name: autor,
      note,
      tipo: p.tipo,
      next_contact_date: p.next_contact_date,
    });
  }

  async update(user: User, id: number, dto: UpdateQuotationFollowupDto) {
    this.logger.info(`update followup ${id} company ${user.company_id}`);
    try {
      // Marcar "Listo" NO es editar la nota: es cerrar una tarea. La
      // regla "solo el autor modifica su nota" protege las PALABRAS de
      // otro —la historia no se reescribe— pero no puede impedir que
      // quien hizo la llamada la dé por hecha (07-08: las notas eran de
      // Camila y Felipe recibía 403 al apretar Listo). Cuando lo único
      // que viaja es el cumplido, basta con que la nota sea de la
      // empresa; para cualquier otro cambio sigue mandando la autoría.
      const soloCumplido =
        dto.next_contact_done_at !== undefined &&
        dto.note === undefined &&
        dto.tipo === undefined &&
        dto.next_contact_date === undefined;
      if (soloCumplido) {
        const nota = await this.followupsRepository.findById(
          user.company_id,
          id,
        );
        if (!nota) {
          throw new NotFoundException('Nota de seguimiento no encontrada');
        }
        if (nota.tipo === TIPO_CAMBIO_DE_ESTADO) {
          throw new ForbiddenException(EL_CAMBIO_DE_ESTADO_NO_SE_EDITA);
        }
      } else {
        await this.assertAuthor(user, id);
      }
      const fields: UpdateFollowupPayload = {
        // La hora de edición la pone el servidor, no el cliente.
        updated_at: new Date().toISOString(),
      };
      if (dto.note !== undefined) {
        const note = dto.note.trim();
        if (!note) {
          throw new BadRequestException('La nota no puede estar vacía');
        }
        fields.note = note;
      }
      if (dto.tipo !== undefined) fields.tipo = dto.tipo;
      if (dto.next_contact_date !== undefined) {
        fields.next_contact_date = dto.next_contact_date;
      }
      // "Listo": da el pendiente por cumplido sin borrar la fecha. Con
      // null vuelve a quedar pendiente (migración 65).
      if (dto.next_contact_done_at !== undefined) {
        fields.next_contact_done_at = dto.next_contact_done_at;
      }
      return await this.followupsRepository.update(user.company_id, id, fields);
    } catch (error) {
      this.logger.error(error);
      throw error;
    }
  }

  async remove(user: User, id: number) {
    this.logger.info(`remove followup ${id} company ${user.company_id}`);
    try {
      await this.assertAuthor(user, id);
      return await this.followupsRepository.remove(user.company_id, id);
    } catch (error) {
      this.logger.error(error);
      throw error;
    }
  }

  // Doble candado de escritura: la nota debe ser de la EMPRESA de la
  // sesión (el findById ya filtra company_id) y del AUTOR de la sesión.
  private async assertAuthor(user: User, id: number) {
    const followup = await this.followupsRepository.findById(
      user.company_id,
      id,
    );
    if (!followup) {
      throw new NotFoundException('Nota de seguimiento no encontrada');
    }
    // El cambio de estado es un registro (09-11-2026): ni su autor lo
    // edita ni lo borra, igual que las notas de BelIA.
    if (followup.tipo === TIPO_CAMBIO_DE_ESTADO) {
      throw new ForbiddenException(EL_CAMBIO_DE_ESTADO_NO_SE_EDITA);
    }
    // Las notas escritas ANTES del arreglo tienen el autor en null. No
    // se pueden dejar bloqueadas para siempre: en esas se cae al nombre
    // congelado, que es la identidad que sí se guardó (el correo de
    // quien escribió).
    const esAutor =
      followup.author_user_id != null
        ? followup.author_user_id === user.id
        : !!user.email &&
          (followup.author_name || '').toLowerCase() ===
            user.email.toLowerCase();
    if (!esAutor) {
      throw new ForbiddenException('Solo el autor puede modificar su nota');
    }
    return followup;
  }
}
