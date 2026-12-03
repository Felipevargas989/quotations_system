import { BadRequestException } from '@nestjs/common';
import { diasEntre, sumarDias } from '../../quotations/generar/fechas';

/**
 * EL PERÍODO DE LA LISTA DE FACTURACIÓN (doc 19 §9.22, sprint 2), aparte
 * de `notas.service.ts` para que no pase las 800 líneas.
 */

/** El primer y el siguiente día del mes (AAAA-MM-DD). */
const delMes = (mes: string) => {
  const [a, m] = mes.split('-').map(Number);
  const siguiente =
    m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, '0')}`;
  return { desde: `${mes}-01`, hasta: `${siguiente}-01` };
};

/** Un mes (AAAA-MM) o un rango de fechas con las dos incluidas (§9.22). */
export type PeriodoDeLaLista =
  | string
  | { desde?: string; hasta?: string }
  | undefined;

/** Hasta un año de documentos por vez: lo que cabe en la pantalla y en el
 *  reporte de una sola pasada. */
const MAXIMO_DE_DIAS = 366;

/** ¿Es una fecha del calendario? (AAAA-MM-DD; el 31-02 no). */
const esFecha = (f: string) => {
  const d = new Date(`${f}T00:00:00Z`);
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(f) &&
    !Number.isNaN(d.getTime()) &&
    d.toISOString().slice(0, 10) === f
  );
};

/**
 * El período de la lista (doc 19 §9.22, sprint 2): el mes que se pide (el
 * de hoy si no se dice), o el rango «desde»–«hasta» de los filtros, con las
 * dos fechas incluidas. `hastaExcluido` es el día siguiente a «hasta», como
 * lo pide la consulta.
 */
export const periodoDeLaLista = (periodo: PeriodoDeLaLista, hoy: string) => {
  if (typeof periodo === 'object') {
    const { desde, hasta } = periodo;
    if (!desde || !hasta)
      throw new BadRequestException('Faltan las dos fechas: desde y hasta');
    if (!esFecha(desde) || !esFecha(hasta))
      throw new BadRequestException('Esa fecha no existe en el calendario');
    if (desde > hasta)
      throw new BadRequestException('La fecha «desde» va antes que «hasta»');
    if (diasEntre(desde, hasta) + 1 > MAXIMO_DE_DIAS)
      throw new BadRequestException(
        'El rango va hasta un año: acórtalo o bájalo por partes',
      );
    return {
      mes: desde.slice(0, 7),
      desde,
      hasta,
      hastaExcluido: sumarDias(hasta, 1),
    };
  }
  const mes = periodo ?? hoy.slice(0, 7);
  const { desde, hasta: hastaExcluido } = delMes(mes);
  return { mes, desde, hasta: sumarDias(hastaExcluido, -1), hastaExcluido };
};

/**
 * Cómo queda cada documento para el filtro «Estado» de la lista (§9.22):
 * vigente (también la corregida, que vale entera), rebajada, anulada o por
 * confirmar; una nota que no está anulada es solo una nota.
 */
export type SituacionEnLaLista =
  | 'vigente'
  | 'rebajada'
  | 'anulada'
  | 'por_confirmar'
  | 'nota';
