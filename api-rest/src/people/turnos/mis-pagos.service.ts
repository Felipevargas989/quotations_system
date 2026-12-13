import {
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { hoyEnChile } from 'src/payments/cuotas-que-se-llenan';
import { PeopleRepository } from '../people.repository';
import { claveDelRut, misPagos, sigueVigente } from './mis-pagos';
import { MisPagosRepository } from './mis-pagos.repository';
import { type RespuestaGuardada, seConfirma } from './turnos';
import { type EnlaceDeTurnos, TurnosRepository } from './turnos.repository';

/** Todo lo de una persona, leído una sola vez por visita. */
export type LoDeLaPersona = Awaited<ReturnType<MisPagosService['leer']>>;

/**
 * «MIS PAGOS» EN EL LINK DEL TRABAJADOR (doc 10 §27.1, 13-12-2026).
 *
 * Lee su historial, dice si el link sigue vigente y muestra los pagos solo
 * con la clave: los 4 últimos números de su RUT.
 */
@Injectable()
export class MisPagosService {
  constructor(
    private readonly repo: MisPagosRepository,
    private readonly turnos: TurnosRepository,
    private readonly people: PeopleRepository,
  ) {}

  async leer(companyId: number, personId: number) {
    const filas = await this.repo.historial(companyId, personId);
    const unicos = (xs: (string | null)[]) => [
      ...new Set(xs.filter((x): x is string => !!x)),
    ];
    const [marcas, fichasCerradas, diasLiquidados, respuestas] =
      await Promise.all([
        this.repo.marcas(companyId, personId),
        this.people.fichasCerradas(
          companyId,
          unicos(filas.map((f) => f.quotation_id)),
        ),
        this.people.diasLiquidados(
          companyId,
          unicos(
            filas.map((f) =>
              f.quotation_id ? null : String(f.day).slice(0, 10),
            ),
          ),
        ),
        this.turnos.respuestasDe(
          companyId,
          filas.map((f) => f.id),
        ),
      ]);
    // Solo las suyas: la silla puede haber cambiado de dueño.
    const suyas = new Map<number, RespuestaGuardada>(
      respuestas
        .filter((r) => r.person_id === personId)
        .map((r) => [r.event_staff_id, r]),
    );
    const pagos = misPagos({
      filas,
      marcas,
      fichasCerradas,
      diasLiquidados,
      respuestas: suyas,
      hoy: hoyEnChile(),
    });
    return { filas, respuestas: suyas, pagos };
  }

  /** `sinLoQueViene`: ¿estaba vivo antes de sus turnos nuevos? */
  vigente(
    e: Pick<EnlaceDeTurnos, 'hasta'>,
    lo: LoDeLaPersona,
    sinLoQueViene = false,
  ) {
    const hoy = hoyEnChile();
    const dias = lo.filas
      .filter(seConfirma)
      .map((f) => String(f.day).slice(0, 10))
      .filter((d) => !sinLoQueViene || d < hoy);
    const ultimoTurno = [e.hasta, ...dias].reduce((a, b) => (a > b ? a : b));
    return sigueVigente({ pagos: lo.pagos, ultimoTurno, hoy });
  }

  async tieneRut(companyId: number, personId: number) {
    return claveDelRut(await this.repo.rutDe(companyId, personId)) !== null;
  }

  /**
   * Los pagos, solo con la clave. Primero se gasta el intento y después se
   * mira: así probar muchas a la vez no rinde más que de a una. Los avisos
   * no dicen qué parte falló, y la clave no se escribe en ningún lado.
   */
  async verConClave(e: EnlaceDeTurnos, clave: string, lo: LoDeLaPersona) {
    const buena = claveDelRut(await this.repo.rutDe(e.company_id, e.person_id));
    if (buena === null)
      throw new ForbiddenException(
        'Pídele al equipo que complete tu RUT para ver tus pagos.',
      );
    if (!(await this.repo.gastarIntento(e.id)))
      throw new HttpException(
        'Demasiados intentos. Prueba de nuevo en una hora.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    if (clave !== buena)
      throw new ForbiddenException(
        'No pudimos mostrar tus pagos. Revisa los números e intenta de nuevo.',
      );
    await this.repo.claveCorrecta(e.company_id, e.id);
    return lo.pagos;
  }
}
