import { unaNoche } from './links';
import type { ReservaDelChat } from './reservas.repository';

// LO QUE BELIA LE DICE AL CLIENTE DE SU RESERVA cuando atiende sola (doc 28
// §26). Textos fijos: los montos, el plazo y el link no los escribe la IA. El
// primero también sale cuando la reserva la aprueba una persona.

const pesos = (n: number) => `$${n.toLocaleString('es-CL')}`;

const dia = (fecha: string) =>
  new Date(`${fecha}T00:00:00Z`).toLocaleDateString('es-CL', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'long',
  });

export const cuando = (momento: string) => {
  const m = new Date(momento);
  const zona = { timeZone: 'America/Santiago' };
  const fecha = m.toLocaleDateString('es-CL', {
    ...zona,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  const hora = m.toLocaleTimeString('es-CL', {
    ...zona,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  return `${fecha.replace(',', '')} a las ${hora}`;
};

/** «las 23:50 de hoy»; si ya es otro día, con la fecha. */
const hastaCuando = (momento: string) => {
  const [fecha, hora] = cuando(momento).split(' a las ');
  return fecha === cuando(new Date().toISOString()).split(' a las ')[0]
    ? `las ${hora} de hoy`
    : `el ${fecha} a las ${hora}`;
};

/** «del 12 al 15 de enero»; con meses distintos, los dos. */
const delAl = (llegada: string, salida: string) =>
  llegada.slice(0, 7) === salida.slice(0, 7)
    ? `del ${String(Number(llegada.slice(8, 10)))} al ${dia(salida)}`
    : `del ${dia(llegada)} al ${dia(salida)}`;

const estadia = (r: ReservaDelChat) =>
  `${r.cabana.toLowerCase()}, ${delAl(r.llegada, r.salida)}`;

export const avisoDeReserva = (r: ReservaDelChat): string => {
  const total = Number(r.total);
  const noche = Number(r.link_monto ?? unaNoche(r));
  return [
    `Listo, ${r.nombre}: te guardamos la ${estadia(r)}. Son ${pesos(total)} en total, con IVA.`,
    // En una sola noche, una noche es todo: no queda nada para después.
    `Para confirmarla, paga ${total > noche ? `una noche (${pesos(noche)})` : 'el total'} en este link: ${r.link_pago ?? ''}`,
    [
      r.vence_en && `Te la guardamos hasta ${hastaCuando(r.vence_en)}.`,
      total > noche &&
        `Los ${pesos(total - noche)} que faltan los pagas al llegar.`,
    ]
      .filter(Boolean)
      .join(' '),
    'Cuando pagues, la confirmación puede demorar hasta 30 minutos. Te avisamos por aquí apenas esté lista.',
  ]
    .filter(Boolean)
    .join('\n\n');
};

export const avisoDePago = (r: ReservaDelChat): string => {
  const pagado = Number(r.pagado ?? 0);
  const falta = Math.max(0, Number(r.total) - pagado);
  return `Recibimos tu pago de ${pesos(pagado)}, ${r.nombre}. Tu ${estadia(r)}, quedó confirmada.${falta ? ` Al llegar pagas los ${pesos(falta)} que faltan.` : ' Está pagada completa.'} Los esperamos desde las 15:00.`;
};

export const avisoDePlazoCumplido = (r: ReservaDelChat): string =>
  `Hola, ${r.nombre}. Se cumplió el plazo y no nos llegó el pago, así que la ${estadia(r)}, quedó libre y el link ya no sirve. Si todavía la quieres, escríbenos por aquí y vemos si sigue disponible.`;
