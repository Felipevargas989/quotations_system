/** Instagram acepta hasta 1.000 bytes por mensaje (una tilde pesa dos). */
export const MAXIMO_DE_INSTAGRAM = 1000;

/** Corta un texto largo donde se lee bien: entre párrafos, frases o
 *  palabras. Una palabra más larga que el tope (un link) se corta igual. */
export function enPartes(texto: string, tope: number): string[] {
  const partes: string[] = [];
  let queda = texto.trim();
  while (Buffer.byteLength(queda) > tope) {
    let cabe = '';
    let bytes = 0;
    for (const letra of queda) {
      bytes += Buffer.byteLength(letra);
      if (bytes > tope) break;
      cabe += letra;
    }
    // Lo que sigue también cuenta: puede calzar justo antes de un espacio.
    const ventana = queda.slice(0, cabe.length + 1);
    const corte =
      [/\n\s*\n/g, /\n/g, /(?<=[.!?…])\s/g, /\s/g]
        .map((donde) => [...ventana.matchAll(donde)].at(-1)?.index ?? 0)
        // Un corte muy al comienzo deja un mensaje de una línea suelta.
        .find((i) => i > cabe.length / 3) ?? cabe.length;
    partes.push(queda.slice(0, corte).trim());
    queda = queda.slice(corte).trim();
  }
  return [...partes, queda];
}
