/**
 * EL CANDADO A LO PAGADO (doc 10 §15, 20-11-2026).
 *
 * Felipe: «Una vez que el día se paga y se liquida, ya no se puede
 * editar, ni sumar, ni nada. Si no, va a pasar esto, que se van a
 * modificar los días para atrás, que ya están pagados, y el sistema va a
 * quedar en un bucle porque no se puede pagar y no se puede borrar y no
 * se sabe por qué pasó esto.»
 *
 * Lo que lo gatilló, en producción: el día de staff 09-11 se pagó en la
 * nómina del 10-11; el 11-11 se anotó a una persona más en ese día (quedó
 * suelta, imposible de pagar y de reabrir), y el 19-11 se bajó de $25.000
 * a $20.000 el monto de una fila ya pagada.
 *
 * LA REGLA, una sola: un día de staff o un evento con CUALQUIER fila en
 * una nómina (jornada o propina) queda congelado entero: no se agrega,
 * no se cambia y no se borra ninguna de sus filas. Es la misma regla que
 * ya usaba «Devolver a Liquidación» (`hayPagosEn`): las dos miran el
 * mismo grupo.
 *
 * LIQUIDADO TAMBIÉN CIERRA (doc 10 §19, 03-12-2026). Felipe: «todo se
 * achura cuando se liquida». El grupo se cierra al LIQUIDARSE, no recién
 * al pagarse: un evento con su ficha cerrada (`staff_sheets.closed_at`),
 * un día de staff con su propina resuelta (`tip_pools.distributed_at`,
 * repartida o «sin propina»). Lo pagado siempre estuvo liquidado antes
 * (medido en producción el 03-12-2026: ningún grupo en una nómina sin
 * liquidar), así que «pagado» queda como el caso más fuerte del mismo
 * cierre, con su propio mensaje. Lo liquidado sin pagar se abre con
 * «Devolver a Liquidación»; lo pagado no se abre nunca.
 *
 * Funciones puras: qué es un grupo, cómo se juntan los dos cierres y qué
 * dice el mensaje. Las lecturas y el candado en sí viven en
 * CandadoDeNominaRepository, que llaman las escrituras de jornadas de
 * PeopleRepository.
 */

/** Un evento entero, o un día de staff (las filas sin evento de ese día). */
export type Grupo =
  | { quotation_id: string; day?: undefined }
  | { quotation_id?: undefined; day: string };

/** El grupo de una fila: su evento, o su día si no tiene evento. */
export function grupoDe(fila: {
  quotation_id?: string | null;
  day?: string | null;
}): Grupo | null {
  if (fila.quotation_id) return { quotation_id: fila.quotation_id };
  if (fila.day) return { day: String(fila.day).slice(0, 10) };
  return null;
}

/** Una clave para comparar grupos: «ev:<uuid>» o «dia:2026-11-09». */
export function claveDe(g: Grupo): string {
  return g.quotation_id ? `ev:${g.quotation_id}` : `dia:${g.day}`;
}

/** Por qué está cerrado un grupo: ya se pagó en una nómina (con cuál,
 *  para nombrarla en el mensaje), o está liquidado y espera nómina. */
export type Sello =
  | { motivo: 'pagado'; payroll_id: number; label: string | null }
  | { motivo: 'liquidado'; payroll_id?: undefined; label?: undefined };

/** Qué mira el candado. Por defecto, todo el cierre (liquidado o
 *  pagado): así se cierra el personal. Con `soloLoPagado`, solo la
 *  nómina: la propina de un día liquidado se puede volver a repartir
 *  mientras no se pague, porque repartir es parte de la liquidación y no
 *  cambia quién vino ni cuánto trabajó. */
export interface OpcionesDelCandado {
  soloLoPagado?: boolean;
}

/** Lo del invitado y del reparto es propina: un día liquidado se puede
 *  volver a repartir mientras no se pague. */
export const PROPINA: OpcionesDelCandado = { soloLoPagado: true };

/** Junta los dos cierres: lo pagado gana (es el más fuerte y su mensaje
 *  nombra la nómina); lo liquidado entra solo si no se pidió lo pagado. */
export function juntarCierres(
  pagados: ReadonlyMap<string, Sello>,
  liquidados: ReadonlySet<string>,
  opciones: OpcionesDelCandado = {},
): Map<string, Sello> {
  const out = new Map(pagados);
  if (opciones.soloLoPagado) return out;
  for (const k of liquidados) {
    if (!out.has(k)) out.set(k, { motivo: 'liquidado' });
  }
  return out;
}

/** «Este día ya se pagó en la Nómina 10-11-2026: …» o «Este evento ya
 *  se liquidó: …». */
export function mensajeDelCandado(g: Grupo, sello: Sello): string {
  const que = g.quotation_id ? 'Este evento' : 'Este día';
  if (sello.motivo === 'liquidado') {
    return `${que} ya se liquidó: no se puede agregar, cambiar ni sacar a nadie. Si hay que corregir algo, devuélvelo a Liquidación (Nómina → Liquidaciones por pagar).`;
  }
  const nomina = sello.label?.trim() || `nómina N° ${sello.payroll_id}`;
  return `${que} ya se pagó en la ${nomina}: no se puede agregar, cambiar ni borrar nada. Si falta pagar algo, anótalo como ajuste en un día abierto.`;
}
