import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { TareasDelDiaRepository } from './tareas-del-dia.repository';

const DIA = /^\d{4}-\d{2}-\d{2}$/;
/** Lo que cabe en una casilla y en el recuadro (holgado: la hoja corta). */
export const LARGO_TAREA = 500;
export const LARGO_GENERALES = 4000;

/** Texto limpio: sin espacios a los lados, y vacío = null. */
export function limpio(v: string | null | undefined, largo: number) {
  const t = (v ?? '').trim();
  if (!t) return null;
  if (t.length > largo)
    throw new BadRequestException(
      `Las tareas no pueden pasar de ${largo} letras`,
    );
  return t;
}

export function exigirDia(fecha: string) {
  if (!DIA.test(fecha ?? '')) throw new BadRequestException('Falta el día');
}

/**
 * EL PLAN DEL DÍA (doc 10 §21, 05-12-2026): las tareas se asignan una
 * vez confirmada la gente, en el detalle del día, NUNCA en la casilla
 * donde se confirma horario y monto. No tocan plata: un día liquidado o
 * pagado se sigue pudiendo anotar (decisión del 05-12-2026).
 */
@Injectable()
export class TareasDelDiaService {
  constructor(private readonly repo: TareasDelDiaRepository) {}

  async delDia(companyId: number, fecha: string) {
    exigirDia(fecha);
    return this.repo.delDia(companyId, fecha);
  }

  async guardarDeLaPersona(
    companyId: number,
    fecha: string,
    personId: number,
    dto: { tareas_am?: string | null; tareas_pm?: string | null },
    usuario: string | null,
  ) {
    exigirDia(fecha);
    if (!(await this.repo.esPersonaDeLaEmpresa(companyId, personId)))
      throw new NotFoundException('No existe esa persona');
    const t = {
      person_id: personId,
      tareas_am: limpio(dto.tareas_am, LARGO_TAREA),
      tareas_pm: limpio(dto.tareas_pm, LARGO_TAREA),
    };
    await this.repo.guardarDeLaPersona(companyId, fecha, t, usuario);
    return t;
  }

  async guardarGenerales(
    companyId: number,
    fecha: string,
    texto: string | null | undefined,
    usuario: string | null,
  ) {
    exigirDia(fecha);
    const t = limpio(texto, LARGO_GENERALES);
    await this.repo.guardarGenerales(companyId, fecha, t, usuario);
    return { generales: t };
  }
}
