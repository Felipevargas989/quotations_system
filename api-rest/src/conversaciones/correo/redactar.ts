const escapar = (t: string) =>
  t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const ENLACE = /https?:\/\/[^\s<>()]+[^\s<>().,;:!?»"']/g;

/** El texto del chat como correo: un párrafo por bloque, los enlaces se
 *  pueden pinchar y las tildes van como entidades. La letra y la firma las
 *  pone el buzón. */
export const comoCorreo = (texto: string): string =>
  texto
    .trim()
    .split(/\n{2,}/)
    .map((p) => escapar(p.trim()).replace(/\n/g, '<br>'))
    .filter(Boolean)
    .map(
      (p) =>
        `<p>${p.replace(ENLACE, (u) => `<a href="${u.replace(/"/g, '%22')}">${u}</a>`)}</p>`,
    )
    .join('')
    .replace(/[\u0080-\u{10ffff}]/gu, (c) => `&#${String(c.codePointAt(0))};`);
