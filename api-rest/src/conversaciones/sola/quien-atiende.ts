import type {
  Canal,
  Conversacion,
  Mensaje,
} from '../conversaciones.repository';
import { esAutomatica } from '../respuestas-automaticas';

// QUIÉN ATIENDE UN CHAT (doc 28 §31). El canal dice cómo se atiende a todos;
// `persona` y `belia` son la decisión sobre un chat y mandan sobre el canal.

/** El equipo atiende de 9:00 a 19:00; el resto es la noche. */
const ABRE = 9;
const CIERRA = 19;

export const horaEnChile = (ahora: Date) =>
  Number(
    ahora.toLocaleString('en-GB', {
      timeZone: 'America/Santiago',
      hour: '2-digit',
      hour12: false,
    }),
  );

export const esDeNoche = (ahora: Date) => {
  const hora = horaEnChile(ahora);
  return hora < ABRE || hora >= CIERRA;
};

type DeQuien = Pick<Canal, 'activo' | 'belia' | 'cuando'>;
type Pendiente = Partial<Pick<Conversacion, 'espera_equipo_en' | 'vuelve_a'>>;

/** Verdadero si ahora contesta BelIA sola en este chat. Un chat tiene un solo
 *  responsable (§97): lo que espera a una persona es de ella de día, y de
 *  noche lo sigue BelIA. */
export const atiendeBelia = (
  canal: DeQuien,
  chat: Pick<Conversacion, 'estado'> & Pendiente,
  ahora = new Date(),
): boolean => {
  if (!canal.activo || canal.belia === 'apagada') return false;
  if (chat.espera_equipo_en && !esDeNoche(ahora)) return false;
  if (chat.estado === 'belia') return true;
  return (
    chat.estado === 'nueva' &&
    canal.belia === 'sola' &&
    (canal.cuando === 'siempre' || esDeNoche(ahora))
  );
};

/** De quién se ve el chat (§97). Lo que BelIA pasó de noche sigue siendo suyo
 *  hasta las 9:00, aunque no le quede nada que contestar. Si no pudo
 *  contestar, ya es de la persona. */
export const loLlevaBelia = (
  canal: DeQuien,
  chat: Pick<Conversacion, 'estado' | 'ultimo_sentido'> & Pendiente,
  ahora = new Date(),
): boolean =>
  atiendeBelia(canal, chat, ahora) ||
  (chat.estado === 'persona' &&
    !!chat.vuelve_a &&
    !!chat.espera_equipo_en &&
    chat.ultimo_sentido === 'sale' &&
    esDeNoche(ahora) &&
    atiendeBelia(canal, { estado: chat.vuelve_a }, ahora));

/** BelIA pasó el chat porque le faltaba un dato y nadie lo ha tomado (§33):
 *  de noche lo retoma si el cliente escribe (§97). Si alguien lo tomó, `vuelve_a` se borra; si ya contestó, aunque
 *  sea desde el teléfono, sigue siendo suyo. */
export const puedeRetomar = (
  chat: Pick<Conversacion, 'estado' | 'vuelve_a'>,
  mensajes: Pick<Mensaje, 'sentido' | 'autor' | 'autor_nombre' | 'estado'>[],
): boolean => {
  const ultima = mensajes
    .filter(
      (m) => m.sentido === 'sale' && m.estado !== 'fallo' && !esAutomatica(m),
    )
    .at(-1);
  return (
    chat.estado === 'persona' &&
    !!chat.vuelve_a &&
    (!ultima || ultima.autor === 'belia')
  );
};

/** En un canal que solo sugiere, soltarle un chat a BelIA es una excepción:
 *  la decide un administrador. */
export const puedeDejarselo = (
  canal: Pick<Canal, 'activo' | 'belia'>,
  cargo: string,
): boolean =>
  canal.activo &&
  (canal.belia === 'sola' ||
    (canal.belia === 'sugiere' && cargo === 'administrador'));
