/**
 * PROMETER NO ES CONTESTAR (doc 28 §104). «Un ejecutivo la atiende por este
 * chat» deja al cliente esperando a otra persona: el chat sigue pendiente. Con
 * una condición («cuando mandes el comprobante…») le toca al cliente.
 */
const ALGUIEN = '(?:ejecutiv[oa]|recepci[oó]n)';
const HARA =
  '(?:va a|atiend|respond|contest|confirm|contact|llam|escrib|avis|solucion|revis|ve\\b)';
const PROMESAS = [
  new RegExp(`${ALGUIEN}\\b.{0,90}?\\b(?:te|les?|l[oa]s?)\\s+${HARA}`, 'i'),
  new RegExp(
    `\\b(?:confirma|responde|contesta|atiende)\\s+(?:el |la |un |una )?${ALGUIEN}`,
    'i',
  ),
];
const CON_CONDICION = /(?:^|[\s,;:])(?:cuando|si|en cuanto)\s/i;

export const prometeQueOtroResponde = (texto: string | null): boolean =>
  (texto ?? '').split(/[.!?\n]+/).some((frase) =>
    PROMESAS.some((p) => {
      const donde = frase.search(p);
      return donde >= 0 && !CON_CONDICION.test(frase.slice(0, donde));
    }),
  );
