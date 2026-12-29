import { resumenDe } from './meta/entrada';
import { esAutomatica } from './respuestas-automaticas';
import type { Conversacion, Mensaje } from './tipos';

/** El cliente borró su último mensaje (doc 28 §99): la bandeja vuelve a lo
 *  último que sigue escrito. Si no queda nada, nadie tiene que contestar. */
export const loQueQueda = (
  mensajes: Mensaje[],
): Partial<
  Pick<Conversacion, 'ultimo_mensaje' | 'ultimo_sentido' | 'sin_leer'>
> => {
  const ultimo = mensajes
    .filter(
      (m) => m.estado !== 'borrado' && m.estado !== 'fallo' && !esAutomatica(m),
    )
    .at(-1);
  return ultimo
    ? {
        ultimo_mensaje: resumenDe(ultimo.texto, ultimo.adjuntos),
        ultimo_sentido: ultimo.sentido,
      }
    : { ultimo_mensaje: 'Mensaje borrado', ultimo_sentido: null, sin_leer: 0 };
};
