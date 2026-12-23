import type { CotizacionDelChat } from './cotizaciones-del-chat.repository';

// LO QUE LEE EL CLIENTE junto al PDF (doc 28 §32). Texto fijo: el número, la
// fecha y el total no los escribe la IA.

export const pesos = (n: number) => `$${Math.round(n).toLocaleString('es-CL')}`;

export const diaDelEvento = (fecha: string) =>
  new Date(`${fecha.slice(0, 10)}T00:00:00Z`)
    .toLocaleDateString('es-CL', {
      timeZone: 'UTC',
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    })
    .replace(',', '');

/** `abono`: el % con que se reserva la fecha, si la empresa pide uno. */
export const avisoDeCotizacion = (
  c: Pick<CotizacionDelChat, 'nombre' | 'fecha'>,
  q: NonNullable<CotizacionDelChat['cotizacion']>,
  abono: number | null,
): string =>
  [
    `${c.nombre.split(' ')[0]}, aquí va tu cotización N° ${String(q.quotation_number)} para el ${diaDelEvento(q.event_date ?? c.fecha)}, ${String(q.people_count ?? 0)} personas: ${pesos(Number(q.total_amount))} en total, con IVA. El detalle está en el PDF.`,
    abono
      ? `La fecha queda reservada con el pago del ${String(abono)}%.`
      : 'La fecha todavía no queda reservada.',
    'Si quieres cambiar algo, escríbenos por aquí.',
  ].join(' ');
