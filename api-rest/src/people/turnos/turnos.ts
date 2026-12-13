import { createHash, randomInt } from 'crypto';

/**
 * CONFIRMAR TURNOS DESDE UN LINK (doc 10 §27, 12-12-2026): las reglas, sin
 * base de datos. La persona solo dice «confirmo» o «no puedo»; el horario y
 * el monto salen siempre de `event_staff`.
 */
export type Respuesta = 'si' | 'no';
export type EstadoDelTurno = 'si' | 'no' | 'pendiente';

export interface JornadaParaConfirmar {
  id: number;
  person_id: number;
  day: string;
  starts_at: string | null;
  ends_at: string | null;
  amount: number | string | null;
  status: string;
  quotation_id: string | null;
  solo_propina?: boolean | null;
  ajuste?: string | null;
  quotations?: {
    event_type?: string | null;
    quotation_status?: string | null;
    clients?: { name?: string | null } | null;
  } | null;
  management_resources?: { name?: string | null } | null;
  people?: {
    name: string;
    phone?: string | null;
    status?: string | null;
  } | null;
}

export interface RespuestaGuardada {
  event_staff_id: number;
  person_id: number;
  respuesta: Respuesta;
  firma: string;
}

const hora = (h: string | null) => h?.slice(0, 5) ?? null;
const monto = (m: number | string | null) => (m == null ? null : Number(m));

/** Cómo estaba la jornada al responder: queda guardada con la respuesta. */
export const fotoDe = (
  j: Pick<
    JornadaParaConfirmar,
    'day' | 'starts_at' | 'ends_at' | 'amount' | 'quotation_id'
  >,
) => ({
  day: String(j.day).slice(0, 10),
  starts_at: hora(j.starts_at),
  ends_at: hora(j.ends_at),
  amount: monto(j.amount),
  quotation_id: j.quotation_id ?? null,
});

/** La huella de lo que la persona VE: si cambia el día, el horario o el
 *  monto, lo confirmado deja de valer. El evento no entra: no lo ve. */
export const firmaDe = (j: Parameters<typeof fotoDe>[0]) => {
  const f = fotoDe(j);
  return createHash('sha256')
    .update(JSON.stringify([f.day, f.starts_at, f.ends_at, f.amount]))
    .digest('hex')
    .slice(0, 16);
};

const EVENTO_CAIDO = new Set(['cancelada', 'rechazada']);

/** Fuera el día quitado y lo de un evento que ya no va. */
export const sigueEnPie = (j: JornadaParaConfirmar) =>
  j.ajuste !== 'descansa' &&
  !EVENTO_CAIDO.has(j.quotations?.quotation_status ?? '');

/** ¿Se confirma? Lo que sigue en pie, menos la fila de solo propina. */
export const seConfirma = (j: JornadaParaConfirmar) =>
  !j.solo_propina && sigueEnPie(j);

/**
 * En qué quedó una jornada. Manda `event_staff.status`: confirmada es
 * confirmada, la haya confirmado la persona o el equipo por teléfono. La
 * salvedad: confirmada desde el link y cambiada después, vuelve a pendiente.
 * El «no» vale mientras la jornada siga igual.
 */
export function estadoDe(
  j: JornadaParaConfirmar,
  r: RespuestaGuardada | undefined,
): EstadoDelTurno {
  const vale = r !== undefined && r.firma === firmaDe(j);
  if (j.status === 'confirmado')
    return r?.respuesta === 'si' && !vale ? 'pendiente' : 'si';
  return vale && r.respuesta === 'no' ? 'no' : 'pendiente';
}

/** Sin letras ni números que se confundan (i, l, o, 0, 1). */
const LETRAS = 'abcdefghjkmnpqrstuvwxyz23456789';
export const nuevoCodigo = () =>
  Array.from({ length: 10 }, () => LETRAS[randomInt(LETRAS.length)]).join('');
export const tieneFormaDeCodigo = (c: unknown): c is string =>
  typeof c === 'string' && /^[a-z2-9]{10}$/.test(c);

/** Suma días a una fecha aaaa-mm-dd. */
export const masDias = (dia: string, n: number) => {
  const d = new Date(`${dia}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

const enPalabras = (dia: string, opciones: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('es-CL', { ...opciones, timeZone: 'UTC' }).format(
    new Date(`${dia}T00:00:00Z`),
  );
export const diaYMes = (dia: string) =>
  enPalabras(dia, { day: 'numeric', month: 'long' });

/** «del 13 al 21 de diciembre», «del 30 de diciembre al 2 de enero» o «del
 *  13 de diciembre» si es un solo día. */
export function rangoEnPalabras(desde: string, hasta: string) {
  if (desde === hasta) return `del ${diaYMes(desde)}`;
  const mismoMes = desde.slice(0, 7) === hasta.slice(0, 7);
  return `del ${mismoMes ? Number(desde.slice(8)) : diaYMes(desde)} al ${diaYMes(hasta)}`;
}

export const primerNombre = (nombre: string) =>
  nombre.trim().split(/\s+/)[0] ?? '';

/** El mensaje que se abre escrito en WhatsApp. Lo envía la persona que
 *  aprieta el botón: Eventia no manda nada sola. */
export function mensajeDeTurnos(m: {
  nombre: string;
  empresa: string;
  dias: readonly string[];
  faltan: number;
  yaEnviado: boolean;
  enlace: string;
}) {
  const dias = [...m.dias].sort();
  const rango = rangoEnPalabras(dias[0], dias[dias.length - 1]);
  const uno = dias.length === 1;
  const saludo = `Hola ${primerNombre(m.nombre)}, `;
  const texto =
    m.yaEnviado && m.faltan > 0
      ? `te ${m.faltan === 1 ? 'falta 1 turno' : `faltan ${m.faltan} turnos`} por responder en ${m.empresa}. Revísalos y confírmanos si puedes venir:`
      : uno
        ? `este es tu turno ${rango} en ${m.empresa}. Revísalo y confírmanos si puedes venir:`
        : `estos son tus turnos ${rango} en ${m.empresa}. Revísalos y confírmanos si puedes venir:`;
  return `${saludo}${texto}\n${m.enlace}`;
}

/** El enlace de WhatsApp con el texto escrito; null sin un teléfono. */
export function whatsappCon(
  telefono: string | null | undefined,
  texto?: string,
) {
  const d = (telefono ?? '').replace(/\D/g, '');
  if (d.length < 9) return null;
  const numero = d.length === 9 ? `56${d}` : d;
  return `https://wa.me/${numero}${texto ? `?text=${encodeURIComponent(texto)}` : ''}`;
}
