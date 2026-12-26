import type {
  Canal,
  Conversacion,
  EstadoDeConversacion,
} from './conversaciones.repository';
import { atiendeBelia } from './sola/quien-atiende';

// LO QUE TIENE QUE ATENDER UNA PERSONA (doc 28 §43): BelIA o un compañero lo
// derivó y nadie del equipo ha contestado, o el cliente escribió y ahí BelIA
// no contesta sola. Desde el 26-12-2026 (§88) entra también lo de BelIA si
// se quedó callada. La marca, el filtro y el número del menú usan esta regla.

/** Lo que BelIA puede demorar en contestar antes de avisar. */
const CALLADA_MS = 5 * 60_000;

type DeQuien = Pick<Canal, 'id' | 'activo' | 'belia' | 'cuando'>;

export const esperaAlEquipo = (
  canal: DeQuien,
  chat: Pick<
    Conversacion,
    'estado' | 'ultimo_sentido' | 'espera_equipo_en' | 'ultimo_mensaje_en'
  >,
  ahora = new Date(),
): boolean =>
  chat.estado !== 'cerrada' &&
  (Boolean(chat.espera_equipo_en) ||
    (chat.ultimo_sentido === 'entra' &&
      (!atiendeBelia(canal, chat, ahora) ||
        ahora.getTime() - Date.parse(chat.ultimo_mensaje_en ?? '') >
          CALLADA_MS)));

/** La lista, con cada chat marcado o no. */
export const conLaMarca = (canales: DeQuien[], lista: Conversacion[]) =>
  lista.map((c) => {
    const canal = canales.find((k) => k.id === c.canal_id);
    return { ...c, espera_equipo: !!canal && esperaAlEquipo(canal, c) };
  });

const ABIERTOS: EstadoDeConversacion[] = ['nueva', 'belia', 'persona'];

/** La misma regla, como filtro de la base. */
export const filtroParaElEquipo = (
  canales: DeQuien[],
  ahora = new Date(),
): string =>
  [
    'espera_equipo_en.not.is.null',
    `and(ultimo_sentido.eq.entra,ultimo_mensaje_en.lt.${new Date(ahora.getTime() - CALLADA_MS).toISOString()})`,
    ...ABIERTOS.flatMap((estado) => {
      const ids = canales
        .filter((c) => !atiendeBelia(c, { estado }, ahora))
        .map((c) => c.id);
      return ids.length
        ? `and(ultimo_sentido.eq.entra,estado.eq.${estado},canal_id.in.(${ids.join(',')}))`
        : [];
    }),
  ].join(',');

/** Los que está atendiendo BelIA, para mirar cómo responde. */
export const filtroDeBelia = (canales: DeQuien[], ahora = new Date()): string =>
  ABIERTOS.flatMap((estado) => {
    const ids = canales
      .filter((c) => atiendeBelia(c, { estado }, ahora))
      .map((c) => c.id);
    return ids.length
      ? `and(estado.eq.${estado},canal_id.in.(${ids.join(',')}))`
      : [];
  }).join(',') || 'id.eq.0';

/** «BelIA» en «A cargo» no es una persona: se pide por quién contesta. */
export const quePide = (
  canales: DeQuien[],
  espera?: 'equipo',
  de = 'todos',
) => {
  const paraElEquipo = filtroParaElEquipo(canales);
  const deBelia = filtroDeBelia(canales);
  return {
    paraElEquipo,
    deBelia,
    de: de === 'belia' ? 'todos' : de,
    asi: [
      ...(espera ? [paraElEquipo] : []),
      ...(de === 'belia' ? [deBelia] : []),
    ],
  };
};
