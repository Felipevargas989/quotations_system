import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { QuotationFollowupsService } from 'src/quotation-followups/quotation-followups.service';
import type { User } from 'src/users/entities/user.entity';
import { fechaEnChile } from '../seguimiento/elegibles';
import {
  type AceptadaQueChoca,
  type ChoqueDeFecha,
  choquesDe,
  type CotizacionDelChoque,
  diasCerrados,
  esEstadia,
  esExclusiva,
  ESTADOS_VIVOS_DEL_CHOQUE,
  fechasDelTope,
  nombreDeLaAceptada,
  notaDelChoque,
  rangoDe,
  textoDelRango,
} from './choques';
import { ChoquesRepository, type FilaDelChoque } from './choques.repository';

// LOS CHOQUES DE FECHA (Felipe, 18-10-2026; mapa 02 §5.6): cuando una
// cotización se acepta, las vivas que caen en sus fechas llevan el «Tope de
// calendario» (borde rojo) hasta que deja de existir: se cambia la fecha o
// se cierra la cotización (se va solo), o alguien aprieta «Sí, puede
// seguir», que queda anotado en la bitácora. Si cualquiera de las dos cambia
// de fecha, el tope se va o vuelve solo: se calcula cada vez.

const aCotizacion = (f: FilaDelChoque): CotizacionDelChoque => ({
  id: f.id,
  quotation_number: f.quotation_number,
  event_date: f.event_date,
  event_end_date: f.event_end_date,
  cliente: f.clients?.name ?? null,
  exclusiva: esExclusiva(f),
  estadia: esEstadia(f.event_type),
});

@Injectable()
export class ChoquesDeFechaService {
  constructor(
    private readonly repositorio: ChoquesRepository,
    private readonly bitacora: QuotationFollowupsService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(ChoquesDeFechaService.name);
  }

  /** Los topes de calendario de la empresa. */
  async listar(user: User): Promise<ChoqueDeFecha[]> {
    return this.calcular(user.company_id);
  }

  /** Las cotizaciones vivas de la empresa con tope de calendario. Mientras
   *  dure, los seguimientos automáticos se pausan: los correos al cliente
   *  del día 7 y 14 y el seguimiento con IA (Felipe, 18-10: "no tiene
   *  sentido generar un seguimiento insistiéndole a la gente con una fecha
   *  que quizás no le podamos respetar"). */
  async cotizacionesConTope(companyId: number): Promise<Set<string>> {
    const choques = await this.calcular(companyId);
    return new Set(choques.map((c) => c.quotation_id));
  }

  /** Los eventos aceptados que caen en esas fechas, menos los que ya se
   *  revisaron con «Sí, puede seguir». Sin `id`, una que todavía no existe. */
  async aceptadasEn(
    companyId: number,
    q: {
      id?: string;
      event_date: string;
      event_end_date: string | null;
      estadia?: boolean;
    },
  ): Promise<AceptadaQueChoca[]> {
    const hoy = fechaEnChile();
    const [aceptadas, decisiones] = await Promise.all([
      this.repositorio.cotizaciones(companyId, ['aceptada'], hoy),
      q.id ? this.repositorio.decisiones(companyId) : [],
    ]);
    return choquesDe({
      vivas: [{ ...q, id: q.id ?? '', quotation_number: 0, cliente: null }],
      aceptadas: aceptadas.map(aCotizacion),
      decisiones,
      hoy,
    }).map((c) => c.aceptada);
  }

  /** Los días que vienen en que el recinto está cerrado al público porque un
   *  evento lo tiene en exclusiva. Lo lee Bela al contestar (doc 28 §82). */
  async diasCerrados(companyId: number): Promise<string[]> {
    const hoy = fechaEnChile();
    return diasCerrados(
      await this.repositorio.cotizaciones(
        companyId,
        ['aceptada', 'realizada'],
        hoy,
      ),
      hoy,
    );
  }

  /** UN DÍA EXCLUSIVO ES DE UN SOLO EVENTO (Felipe, 26-12-2026; doc 28
   *  §82): "Bloquea los eventos y solo pregunta cuando son estadías". Se
   *  mira antes de aceptar, de prender la exclusividad y de mover de fecha
   *  una aceptada. Lo llaman las puertas de las personas; la ganada de una
   *  licitación, que se acepta sola, no pasa por aquí. */
  async revisarLaExclusividad(
    companyId: number,
    id: string,
    cambio: {
      quotation_status?: string;
      event_date?: string | Date | null;
      event_end_date?: string | Date | null;
      exclusividad?: boolean;
    },
    /** Ya contestó que la estadía y el evento exclusivo van juntos. */
    conEstadias = false,
  ): Promise<void> {
    const q = await this.repositorio.una(companyId, id);
    if (!q) return;
    const yaAceptada = q.quotation_status === 'aceptada';
    const dia = (
      nueva: string | Date | null | undefined,
      vieja: string | null,
    ) =>
      nueva === undefined
        ? vieja
        : nueva instanceof Date
          ? nueva.toISOString()
          : nueva;
    const nueva: FilaDelChoque = {
      ...q,
      exclusividad: cambio.exclusividad ?? q.exclusividad,
      event_date: dia(cambio.event_date, q.event_date),
      event_end_date: dia(cambio.event_end_date, q.event_end_date),
    };
    const [antes, ahora] = [rangoDe(q), rangoDe(nueva)];
    const acepta =
      cambio.quotation_status === 'aceptada' &&
      !yaAceptada &&
      q.quotation_status !== 'realizada';
    const prende = cambio.exclusividad === true && !esExclusiva(q);
    const mueve =
      yaAceptada &&
      !!antes &&
      !!ahora &&
      textoDelRango(antes) !== textoDelRango(ahora);
    if (!acepta && !prende && !mueve) return;

    const hoy = fechaEnChile();
    const [aceptadas, decisiones] = await Promise.all([
      this.repositorio.cotizaciones(companyId, ['aceptada'], hoy),
      acepta ? this.repositorio.decisiones(companyId) : [],
    ]);
    const topes = choquesDe({
      vivas: [aCotizacion(nueva)],
      aceptadas: aceptadas.map(aCotizacion),
      decisiones,
      hoy,
    }).filter((c) => c.freno);
    const otro = topes.find((c) => c.bloquea);
    if (prende) {
      const con = (lista: ChoqueDeFecha[]) =>
        lista
          .map(
            ({ aceptada: a }) =>
              `${nombreDeLaAceptada(a)}, ${fechasDelTope(a)}`,
          )
          .join('; ');
      if (otro) {
        throw new ConflictException(
          `No se puede dejar exclusivo: ya está aceptado ${con(topes.filter((c) => c.bloquea))}. Resuelve esa fecha primero.`,
        );
      }
      // La que todavía no se acepta ya lleva su tope, que pregunta lo mismo.
      if (yaAceptada && topes.length && !conEstadias) {
        throw new ConflictException({
          statusCode: 409,
          codigo: 'HAY_ESTADIAS',
          message: `Esos días está alojado ${con(topes)}.`,
        });
      }
    }
    if (otro) throw new ConflictException(otro.freno);
    if (acepta && topes.length) throw new ConflictException(topes[0].freno);
  }

  private async calcular(companyId: number): Promise<ChoqueDeFecha[]> {
    const hoy = fechaEnChile();
    const [vivas, aceptadas, decisiones] = await Promise.all([
      this.repositorio.cotizaciones(companyId, ESTADOS_VIVOS_DEL_CHOQUE, hoy),
      this.repositorio.cotizaciones(companyId, ['aceptada'], hoy),
      this.repositorio.decisiones(companyId),
    ]);
    return choquesDe({
      vivas: vivas.map(aCotizacion),
      aceptadas: aceptadas.map(aCotizacion),
      decisiones,
      hoy,
    });
  }

  /** «Sí, puede seguir» para un par: la línea en la bitácora de la viva
   *  y la decisión guardada con las fechas de ahora. */
  async seguir(
    user: User,
    quotationId: string,
    aceptadaId: string,
  ): Promise<{ nota: string }> {
    const companyId = user.company_id;
    const hoy = fechaEnChile();
    const [viva, aceptada] = await Promise.all([
      this.repositorio.una(companyId, quotationId),
      this.repositorio.una(companyId, aceptadaId),
    ]);
    if (!viva || !aceptada) {
      throw new NotFoundException('Cotización no encontrada.');
    }
    if (
      !ESTADOS_VIVOS_DEL_CHOQUE.includes(viva.quotation_status) ||
      aceptada.quotation_status !== 'aceptada'
    ) {
      throw new ConflictException(
        'Ya no hay tope que revisar: una de las dos cambió de estado.',
      );
    }
    const [choque] = choquesDe({
      vivas: [aCotizacion(viva)],
      aceptadas: [aCotizacion(aceptada)],
      decisiones: [],
      hoy,
    });
    const rangoViva = rangoDe(viva);
    const rangoAceptada = rangoDe(aceptada);
    if (!choque || !rangoViva || !rangoAceptada) {
      throw new ConflictException(
        'Ya no chocan: alguna de las dos cambió de fecha.',
      );
    }

    if (choque.bloquea) throw new ConflictException(choque.freno);

    const nota = notaDelChoque(choque.aceptada);
    const linea = (await this.bitacora.create(user, {
      quotation_id: viva.id,
      tipo: 'otro',
      note: nota,
    })) as { id?: number } | null;
    await this.repositorio.guardar({
      company_id: companyId,
      quotation_id: viva.id,
      aceptada_id: aceptada.id,
      decision: 'puede_seguir',
      fechas_viva: textoDelRango(rangoViva),
      fechas_aceptada: textoDelRango(rangoAceptada),
      followup_id: linea?.id ?? null,
      decidido_por: user.id ?? null,
    });
    this.logger.info(
      `tope N° ${viva.quotation_number} con N° ${aceptada.quotation_number}: puede seguir`,
    );
    return { nota };
  }
}
