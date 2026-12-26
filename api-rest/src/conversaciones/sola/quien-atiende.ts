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

const esDeNoche = (ahora: Date) => {
  const hora = horaEnChile(ahora);
  return hora < ABRE || hora >= CIERRA;
};

/** Verdadero si ahora contesta BelIA sola en este chat. */
export const atiendeBelia = (
  canal: Pick<Canal, 'activo' | 'belia' | 'cuando'>,
  chat: Pick<Conversacion, 'estado'>,
  ahora = new Date(),
): boolean => {
  if (!canal.activo || canal.belia === 'apagada') return false;
  if (chat.estado === 'belia') return true;
  return (
    chat.estado === 'nueva' &&
    canal.belia === 'sola' &&
    (canal.cuando === 'siempre' || esDeNoche(ahora))
  );
};

/** BelIA pasó el chat porque le faltaba un dato y el cliente volvió a
 *  escribir (§33). Que esté a cargo de Recepción no la detiene: se lo dejó
 *  ella (§83). Si alguien lo tomó, `vuelve_a` se borra; si ya contestó, aunque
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
