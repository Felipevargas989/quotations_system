import type { Mensaje } from './tipos';

/**
 * EL ORDEN DEL CHAT (doc 28 §83). La hora de un mensaje del cliente la pone
 * Meta, en segundos cerrados, y es la de cuando lo mandó; el nuestro lleva la
 * de Eventia. Si escribe justo mientras le contestan, el suyo quedaba «antes»
 * de una respuesta que no lo leyó, y nadie se lo contestaba. Lo que entró
 * después de escribir la respuesta (su id es mayor) va después de ella.
 *
 * Lo que se contestó afuera, desde el teléfono, conserva su hora: quien
 * respondió sí lo había visto.
 */
export const enOrden = <
  M extends Pick<Mensaje, 'id' | 'sentido' | 'autor' | 'enviado_en'>,
>(
  mensajes: M[],
): M[] => {
  let ultimaNuestra = -Infinity;
  const cuando = new Map<number, number>();
  for (const m of [...mensajes].sort((a, b) => a.id - b.id)) {
    const hora = Date.parse(m.enviado_en);
    if (m.sentido === 'entra') cuando.set(m.id, Math.max(hora, ultimaNuestra));
    else {
      cuando.set(m.id, hora);
      if (m.autor !== 'afuera') ultimaNuestra = Math.max(ultimaNuestra, hora);
    }
  }
  return [...mensajes].sort(
    (a, b) => cuando.get(a.id)! - cuando.get(b.id)! || a.id - b.id,
  );
};
