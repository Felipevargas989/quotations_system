import { unaNoche } from './links';
import type { ReservaDelChat } from './reservas.repository';

// LO QUE BELIA LE DICE AL CLIENTE DE SU RESERVA cuando atiende sola (doc 28
// §26). Textos fijos: los montos, el plazo y el link no los escribe la IA. El
// primero es el mismo que propone la pantalla (`reservas.ts`).

const pesos = (n: number) => `$${n.toLocaleString('es-CL')}`;

const dia = (fecha: string) =>
  new Date(`${fecha}T00:00:00Z`).toLocaleDateString('es-CL', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'long',
  });

export const cuando = (momento: string) =>
  new Date(momento).toLocaleString('es-CL', {
    timeZone: 'America/Santiago',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

const estadia = (r: ReservaDelChat) =>
  `${r.cabana.toLowerCase()}, del ${dia(r.llegada)} al ${dia(r.salida)}`;

export const avisoDeReserva = (r: ReservaDelChat): string =>
  `Hola, ${r.nombre}. Dejamos tomada tu ${estadia(r)}: ${pesos(Number(r.total))} en total, con IVA. Para confirmarla falta el pago de una noche (${pesos(Number(r.link_monto ?? unaNoche(r)))})${r.vence_en ? `, hasta el ${cuando(r.vence_en)}` : ''}. Puedes pagarla aquí: ${r.link_pago ?? ''}`;

export const avisoDePago = (r: ReservaDelChat): string => {
  const pagado = Number(r.pagado ?? 0);
  const falta = Math.max(0, Number(r.total) - pagado);
  return `Recibimos tu pago de ${pesos(pagado)}, ${r.nombre}. Tu ${estadia(r)}, quedó confirmada.${falta ? ` Al llegar pagas los ${pesos(falta)} que faltan.` : ' Está pagada completa.'} Los esperamos desde las 15:00.`;
};

export const avisoDePlazoCumplido = (r: ReservaDelChat): string =>
  `Hola, ${r.nombre}. Se cumplió el plazo y no nos llegó el pago, así que la ${estadia(r)}, quedó libre y el link ya no sirve. Si todavía la quieres, escríbenos por aquí y vemos si sigue disponible.`;
