import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PinoLogger } from 'nestjs-pino';
import { CompaniesRepository } from 'src/companies/companies.repository';
import { marcaDesdeFila } from 'src/marketing/marca';
import { hoyEnChile } from 'src/payments/cuotas-que-se-llenan';
import type { UpdateEventStaffDto } from '../dto/event-staff.dto';
import { PeopleService } from '../people.service';
import { yaSeTrabajo } from './mis-pagos';
import { type LoDeLaPersona, MisPagosService } from './mis-pagos.service';
import {
  estadoDe,
  firmaDe,
  fotoDe,
  masDias,
  mensajeDeTurnos,
  nuevoCodigo,
  primerNombre,
  type RespuestaGuardada,
  seConfirma,
  tieneFormaDeCodigo,
  whatsappCon,
} from './turnos';
import type { RespuestaDeTurnoDto } from './turnos.dto';
import { type EnlaceDeTurnos, TurnosRepository } from './turnos.repository';

const NO_VALE =
  'Este link ya no está disponible. Escríbenos y te mandamos uno nuevo.';
const MAXIMO_DE_DIAS = 62;
const YA_CONFIRMADO =
  'Ese turno ya quedó confirmado. Si tienes un problema, habla con quien te citó.';
/** Lo que mira la ficha hacia adelante. */
const DIAS_DE_LA_FICHA = 60;

/**
 * EL LINK PARA CONFIRMAR TURNOS (doc 10 §27, 12-12-2026).
 *
 * Cada freelance ve SUS jornadas y solo puede decir «confirmo» o «no
 * puedo». Confirmar pasa por `PeopleService.updateStaff`, la misma puerta de
 * la planificación: sin monto no se confirma y lo liquidado no se toca.
 */
@Injectable()
export class TurnosService {
  constructor(
    private readonly repo: TurnosRepository,
    private readonly people: PeopleService,
    private readonly companies: CompaniesRepository,
    private readonly config: ConfigService,
    private readonly pagos: MisPagosService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(TurnosService.name);
  }

  private enlaceDe(codigo: string) {
    const base =
      this.config.get<string>('FRONTEND_URL') ?? 'https://www.eventi-app.com';
    return `${base.replace(/\/+$/, '')}/t/${codigo}`;
  }

  private async marcaDe(companyId: number) {
    const { data } = await this.companies.findOne(companyId);
    return marcaDesdeFila(data || {});
  }

  /** Las jornadas que se confirman, cada una con en qué quedó. */
  private async conEstado(
    companyId: number,
    desde: string,
    hasta: string,
    personId?: number,
  ) {
    const jornadas = (
      await this.repo.jornadas(companyId, desde, hasta, personId)
    ).filter(seConfirma);
    const respuestas = await this.repo.respuestasDe(
      companyId,
      jornadas.map((j) => j.id),
    );
    // Por jornada Y persona: la silla puede haber cambiado de dueño.
    const de = new Map<string, RespuestaGuardada>(
      respuestas.map((r) => [`${r.event_staff_id}·${r.person_id}`, r]),
    );
    return jornadas.map((j) => ({
      j,
      estado: estadoDe(j, de.get(`${j.id}·${j.person_id}`)),
      evento: j.quotations
        ? (j.quotations.clients?.name ?? j.quotations.event_type ?? 'Evento')
        : null,
    }));
  }

  // ------------------------------------------------------------------
  // Lo que ve el equipo, en Personal
  // ------------------------------------------------------------------

  private exigirRango(desde: string, hasta: string) {
    if (hasta < desde)
      throw new BadRequestException('La fecha «hasta» va después de «desde»');
    if (hasta > masDias(desde, MAXIMO_DE_DIAS))
      throw new BadRequestException('Elige hasta dos meses por vez');
    const hoy = hoyEnChile();
    return desde < hoy ? hoy : desde;
  }

  async lista(
    companyId: number,
    desdePedido: string,
    hasta: string,
    personId?: number,
  ) {
    const desde = this.exigirRango(desdePedido, hasta);
    if (hasta < desde) return { personas: [] };
    const filas = await this.conEstado(companyId, desde, hasta, personId);
    const porPersona = new Map<number, typeof filas>();
    for (const f of filas) {
      const suyas = porPersona.get(f.j.person_id);
      if (suyas) suyas.push(f);
      else porPersona.set(f.j.person_id, [f]);
    }
    const [enlaces, marca] = await Promise.all([
      this.repo.enlacesDe(companyId, [...porPersona.keys()]),
      this.marcaDe(companyId),
    ]);
    const enlaceDe = new Map(enlaces.map((e) => [e.person_id, e]));
    const personas = [...porPersona].map(([id, suyas]) => {
      const p = suyas[0].j.people;
      const nombre = p?.name ?? '';
      const dias = suyas.map((f) => String(f.j.day).slice(0, 10));
      const e = enlaceDe.get(id);
      // `hasta` es el último turno que el link ya le mostró: si hay uno más
      // nuevo, hay que prepararlo y mandarlo otra vez.
      const sirve = !!e && e.hasta >= dias[dias.length - 1];
      const bloqueada = p?.status === 'bloqueada';
      const faltan = suyas.filter((f) => f.estado === 'pendiente').length;
      const url = sirve && !bloqueada ? this.enlaceDe(e.codigo) : null;
      const mensaje = url
        ? mensajeDeTurnos({
            nombre,
            empresa: marca.nombre,
            dias,
            faltan,
            yaEnviado: e?.enviado_en != null,
            enlace: url,
          })
        : null;
      return {
        person_id: id,
        nombre,
        bloqueada,
        tiene_telefono: whatsappCon(p?.phone) !== null,
        cargos: [
          ...new Set(
            suyas
              .map((f) => f.j.management_resources?.name)
              .filter((c): c is string => !!c),
          ),
        ],
        turnos: suyas.map((f) => ({
          id: f.j.id,
          ...fotoDe(f.j),
          evento: f.evento,
          estado: f.estado,
        })),
        enlace: url
          ? {
              url,
              whatsapp: whatsappCon(p?.phone, mensaje ?? undefined),
              enviado_en: e?.enviado_en ?? null,
              abierto_en: e?.abierto_en ?? null,
            }
          : null,
      };
    });
    return {
      personas: personas.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
    };
  }

  /** Deja listo el link de todos los que tienen turnos en esos días. El que
   *  sigue vigente (§27.1) conserva su código y solo se alarga; el vencido
   *  nace con otro. No envía nada. */
  async preparar(
    companyId: number,
    desdePedido: string,
    hasta: string,
    usuario: string | null,
    personId?: number,
  ) {
    const { personas } = await this.lista(
      companyId,
      desdePedido,
      hasta,
      personId,
    );
    const faltan = personas.filter((p) => !p.enlace && !p.bloqueada);
    const antes = new Map(
      (
        await this.repo.enlacesDe(
          companyId,
          faltan.map((p) => p.person_id),
        )
      ).map((e) => [e.person_id, e]),
    );
    const hoy = hoyEnChile();
    const vivos = new Set<number>();
    await Promise.all(
      [...antes.values()].map(async (e) => {
        const lo = await this.pagos.leer(companyId, e.person_id);
        if (this.pagos.vigente(e, lo, true)) vivos.add(e.person_id);
      }),
    );
    await this.repo.guardarEnlaces(
      faltan.map((p) => {
        const e = antes.get(p.person_id);
        const sigue = e !== undefined && vivos.has(e.person_id);
        return {
          company_id: companyId,
          person_id: p.person_id,
          codigo: sigue ? e.codigo : nuevoCodigo(),
          desde: sigue ? e.desde : hoy,
          // Hasta su último turno: con días nuevos, se alarga.
          hasta: p.turnos[p.turnos.length - 1].day,
          creado_por: usuario,
          creado_en: new Date().toISOString(),
          // Con días nuevos hay que mandarlo otra vez.
          enviado_en: null,
          abierto_en: null,
        };
      }),
    );
    return this.lista(companyId, desdePedido, hasta, personId);
  }

  /**
   * EL LINK DE CADA UNO (doc 10 §27.2). Lo tiene toda persona no bloqueada,
   * con o sin turnos por venir: el equipo decide a quién mandárselo. El
   * vigente conserva su código. No envía nada.
   */
  async linkDe(companyId: number, personId: number, usuario: string | null) {
    const persona = await this.repo.persona(companyId, personId);
    if (!persona) throw new NotFoundException('No encontramos a esa persona');
    if (persona.status === 'bloqueada')
      throw new ConflictException('Está bloqueada: no puede abrir su link');
    const hoy = hoyEnChile();
    const hasta = masDias(hoy, DIAS_DE_LA_FICHA);
    const [conTurnos] = (await this.lista(companyId, hoy, hasta, personId))
      .personas;
    if (conTurnos?.enlace) return { url: conTurnos.enlace.url };
    if (conTurnos) {
      const { personas } = await this.preparar(
        companyId,
        hoy,
        hasta,
        usuario,
        personId,
      );
      const url = personas[0]?.enlace?.url;
      if (url) return { url };
    }
    const [e] = await this.repo.enlacesDe(companyId, [personId]);
    if (e) {
      const lo = await this.pagos.leer(companyId, personId);
      if (this.pagos.vigente(e, lo)) return { url: this.enlaceDe(e.codigo) };
    }
    const codigo = nuevoCodigo();
    await this.repo.guardarEnlaces([
      {
        company_id: companyId,
        person_id: personId,
        codigo,
        desde: hoy,
        // Sin turnos, los 30 días de gracia corren desde hoy.
        hasta: hoy,
        creado_por: usuario,
        creado_en: new Date().toISOString(),
        enviado_en: null,
        abierto_en: null,
      },
    ]);
    return { url: this.enlaceDe(codigo) };
  }

  /** Se copió el link o se abrió WhatsApp con el mensaje escrito: lo más
   *  cerca que Eventia puede saber de que se envió. Enviado hoy, sirve al
   *  menos 30 días más: que no le llegue uno a punto de vencer. */
  async marcarEnviado(companyId: number, personId: number) {
    const hoy = hoyEnChile();
    const [e] = await this.repo.enlacesDe(companyId, [personId]);
    await this.repo.marcar(companyId, personId, {
      enviado_en: new Date().toISOString(),
      ...(e && e.hasta < hoy ? { hasta: hoy } : {}),
    });
    return { ok: true };
  }

  /**
   * SI CAMBIA, SE CONFIRMA DE NUEVO. Después de que el equipo edita una
   * jornada: si la persona había respondido y ya no es lo que vio, su
   * respuesta se borra y la jornada vuelve a «por confirmar». Si en el mismo
   * gesto el equipo la confirmó a mano, manda el equipo.
   */
  async trasElCambio(
    companyId: number,
    fila: Parameters<typeof firmaDe>[0] & {
      id: number;
      status: string;
      person_id?: number | null;
    },
    dto: UpdateEventStaffDto,
  ) {
    const r = (await this.repo.respuestasDe(companyId, [fila.id])).find(
      (x) => x.person_id === fila.person_id,
    );
    if (!r || r.firma === firmaDe(fila)) return fila;
    const reabre =
      r.respuesta === 'si' &&
      fila.status === 'confirmado' &&
      dto.status !== 'confirmado' &&
      // Lo ya trabajado no se vuelve a preguntar (se corrige al liquidar).
      String(fila.day).slice(0, 10) >= hoyEnChile();
    const nueva = reabre
      ? await this.people.updateStaff(
          fila.id,
          { status: 'por_confirmar' },
          companyId,
        )
      : fila;
    await this.repo.borrarRespuesta(companyId, fila.id);
    return nueva;
  }

  // ------------------------------------------------------------------
  // La página de la persona
  // ------------------------------------------------------------------

  private async porCodigo(codigo: string) {
    const e = tieneFormaDeCodigo(codigo)
      ? await this.repo.porCodigo(codigo)
      : null;
    if (!e) throw new NotFoundException(NO_VALE);
    const persona = await this.repo.persona(e.company_id, e.person_id);
    if (!persona || persona.status === 'bloqueada')
      throw new NotFoundException(NO_VALE);
    const lo = await this.pagos.leer(e.company_id, e.person_id);
    if (!this.pagos.vigente(e, lo)) throw new NotFoundException(NO_VALE);
    return { e, persona, lo };
  }

  /** Sus jornadas, cada una con en qué quedó: lo de antes y lo que viene. */
  private suyas(lo: LoDeLaPersona) {
    return lo.filas.filter(seConfirma).map((j) => ({
      j,
      dia: String(j.day).slice(0, 10),
      estado: estadoDe(j, lo.respuestas.get(j.id)),
    }));
  }

  /** Las que todavía se responden: de hoy en adelante. */
  private porVenir(lo: LoDeLaPersona) {
    const hoy = hoyEnChile();
    return this.suyas(lo).filter((f) => f.dia >= hoy);
  }

  /** «Mis pagos», solo con la clave. */
  async misPagos(codigo: string, clave: string) {
    const { e, lo } = await this.porCodigo(codigo);
    return this.pagos.verConClave(e, clave, lo);
  }

  async ver(codigo: string) {
    const { e, persona, lo } = await this.porCodigo(codigo);
    if (!e.abierto_en)
      await this.repo.marcar(e.company_id, e.person_id, {
        abierto_en: new Date().toISOString(),
      });
    return this.vista(e, persona.name, lo);
  }

  private async vista(e: EnlaceDeTurnos, nombre: string, lo: LoDeLaPersona) {
    const [marca, tieneRut] = await Promise.all([
      this.marcaDe(e.company_id),
      this.pagos.tieneRut(e.company_id, e.person_id),
    ]);
    const hoy = hoyEnChile();
    return {
      empresa: {
        nombre: marca.nombre,
        logo: marca.logo,
        color: marca.colorPrimario,
        whatsapp: whatsappCon(marca.whatsapp),
      },
      nombre: primerNombre(nombre),
      hoy,
      /** Sin RUT en la ficha no hay clave: la página pide completarlo. */
      tiene_rut: tieneRut,
      /** Los días que ya pasaron, SIN monto: los montos van con la clave. */
      trabajados: [
        ...new Set(
          this.suyas(lo)
            .filter((f) => yaSeTrabajo(f.j, lo.respuestas.get(f.j.id), hoy))
            .map((f) => f.dia),
        ),
      ],
      turnos: this.porVenir(lo).map(({ j, estado }) => {
        const f = fotoDe(j);
        return {
          turno: j.id,
          firma: firmaDe(j),
          dia: f.day,
          entrada: f.starts_at,
          salida: f.ends_at,
          monto: f.amount,
          cargo: j.management_resources?.name ?? null,
          estado,
        };
      }),
    };
  }

  async responder(codigo: string, respuestas: RespuestaDeTurnoDto[]) {
    const { e, persona, lo } = await this.porCodigo(codigo);
    const suyos = new Map(this.porVenir(lo).map((f) => [f.j.id, f]));

    // Primero se revisa todo; recién después se escribe.
    const pedidas = respuestas.map((r) => {
      const f = suyos.get(r.turno);
      if (!f)
        throw new ConflictException(
          'Uno de tus turnos ya no está. Revisa la lista de nuevo.',
        );
      if (firmaDe(f.j) !== r.firma)
        throw new ConflictException(
          'Uno de tus turnos cambió recién. Revísalo antes de responder.',
        );
      // Confirmar es firme (§27.3): desde el link nadie se echa atrás. Lo
      // reabre el equipo, o un cambio de día, horario o monto.
      if (f.estado === 'si' && r.respuesta !== 'si')
        throw new ConflictException(YA_CONFIRMADO);
      if (r.respuesta === 'si' && !Number(f.j.amount))
        throw new BadRequestException(
          'Ese turno todavía no tiene monto: te avisamos cuando esté.',
        );
      return { f, respuesta: r.respuesta };
    });
    const nuevas = pedidas.filter((p) => p.f.estado !== p.respuesta);
    if (
      nuevas.length > 0 &&
      [...suyos.values()].every((f) => f.estado !== 'pendiente')
    )
      throw new ConflictException(
        'Ya respondiste todos tus turnos. Si algo cambió, escríbenos.',
      );

    for (const { f, respuesta } of nuevas) {
      const status = respuesta === 'si' ? 'confirmado' : 'por_confirmar';
      if (f.j.status !== status)
        await this.people.updateStaff(f.j.id, { status }, e.company_id);
      // «Cambiar» un «no puedo»: queda sin respuesta, para contestar de nuevo.
      if (respuesta === 'pendiente') {
        await this.repo.borrarRespuesta(e.company_id, f.j.id);
        continue;
      }
      await this.repo.guardarRespuesta(e.company_id, {
        event_staff_id: f.j.id,
        person_id: e.person_id,
        respuesta,
        firma: firmaDe(f.j),
        foto: fotoDe(f.j),
      });
    }
    this.logger.info(
      `turnos: la persona ${e.person_id} respondió ${nuevas.length}`,
    );
    return this.vista(
      e,
      persona.name,
      await this.pagos.leer(e.company_id, e.person_id),
    );
  }
}
