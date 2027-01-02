import { esAutomatica } from '../respuestas-automaticas';
import type { Canal, Conversacion, Mensaje } from '../tipos';
import { atiendeBelia } from './quien-atiende';

// EL CLIENTE VUELVE TRAS UN DÍA CALLADO (doc 28 §103). Aquí solo se decide si
// hay que mirarlo; si hay un reclamo lo dice `sigue-la-persona.service.ts`.

export const SILENCIO_PARA_RETOMAR_MS = 24 * 3_600_000;

type DelChat = Pick<
  Mensaje,
  'sentido' | 'autor' | 'autor_nombre' | 'estado' | 'enviado_en'
>;

/** Dónde está lo último nuestro, de quien sea; -1 si no hay. Lo que sigue es
 *  con lo que volvió el cliente. */
export const loUltimoNuestro = (mensajes: DelChat[]): number =>
  mensajes.findLastIndex(
    (m) =>
      m.sentido === 'sale' &&
      m.estado !== 'fallo' &&
      m.estado !== 'borrado' &&
      !esAutomatica(m),
  );

/** Lo último nuestro y cuánto demoró el cliente en volver. Null si no hay nada
 *  nuestro o si él no ha vuelto a escribir. */
const comoVolvio = (mensajes: DelChat[]) => {
  const i = loUltimoNuestro(mensajes);
  const vuelve = mensajes.slice(i + 1).find((m) => m.sentido === 'entra');
  if (i < 0 || !vuelve) return null;
  return {
    ultimo: mensajes[i],
    callado: Date.parse(vuelve.enviado_en) - Date.parse(mensajes[i].enviado_en),
  };
};

/** Lo llevaba una persona, quedó contestado y el cliente vuelve 24 horas
 *  después o más. También si en ese silencio el chat se cerró y se reabrió. */
export const volvioTrasElSilencio = (
  canal: Canal,
  chat: Pick<Conversacion, 'estado' | 'espera_equipo_en'>,
  mensajes: DelChat[],
  ahora = new Date(),
): boolean => {
  if (
    canal.tipo === 'correo' ||
    chat.espera_equipo_en ||
    !atiendeBelia(canal, { estado: 'nueva' }, ahora)
  )
    return false;
  const v = comoVolvio(mensajes);
  if (!v || v.callado < SILENCIO_PARA_RETOMAR_MS) return false;
  return (
    chat.estado === 'persona' ||
    (chat.estado === 'nueva' && v.ultimo.autor !== 'belia')
  );
};
