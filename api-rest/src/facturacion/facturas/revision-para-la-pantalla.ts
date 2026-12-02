import { hoyEnChile } from '../../oportunidades/analisis/comun';
import type { DtePedido, Revision } from './borrador';
import { fechaDeEmision } from './fecha-de-emision';

/**
 * LA REVISIÓN COMO LA VE LA PANTALLA (salió de `facturas.service.ts` el
 * 02-12-2026, cuando la pro forma la necesitó también, doc 19 §9.63). Es la
 * misma revisión de siempre (`revisarDte`): aquí solo se le pone la fecha y
 * se le saca el archivo. La vista previa, la emisión y la pro forma pasan
 * por estas mismas piezas: lo que se ve es lo que sale.
 */

const BOLETA = 39;

/** §9.32: la fecha con que sale la factura (la elegida o la de hoy), y si
 *  cae fuera de lo que se puede, la revisión no queda lista. La boleta va
 *  con la del día. */
export const conLaFecha = (pedida: DtePedido) =>
  fechaDeEmision(
    pedida.tipo === BOLETA ? null : pedida.fecha_emision,
    hoyEnChile(),
  );

export const revisadaConLaFecha = (
  revision: Revision,
  problema: string | null,
): Revision =>
  problema
    ? { ...revision, ok: false, problemas: [problema, ...revision.problemas] }
    : revision;

/** La revisión para la pantalla: sin el archivo. */
export const paraLaPantalla = (r: Revision) => ({
  ok: r.ok,
  montos: r.montos,
  lineas: r.lineas,
  observaciones: r.observaciones,
  avisos: r.avisos,
  problemas: r.problemas,
  // §9.22: contado o crédito con su vencimiento, como va en la factura.
  pago: r.pago,
  faltan: r.faltan,
});
