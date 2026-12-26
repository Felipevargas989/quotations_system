import { aTexto } from 'src/quotations/seguimiento/outlook';

// LO QUE SE VE EN EL GLOBO (doc 28 §78): lo que la persona escribió en ese
// correo, sin el hilo citado abajo ni la firma. El original se abre aparte.

/** Desde aquí empieza lo citado, según el programa de correo. */
const EMPIEZA_LO_CITADO = [
  /^\s*El .{5,200}escribi[oó]:\s*$/im,
  /^\s*On .{5,200}wrote:\s*$/im,
  /^\s*-{2,}\s*(Mensaje original|Original Message|Forwarded message|Mensaje reenviado)\s*-{2,}/im,
  /^\s*_{10,}\s*$/m,
  /^\s*(De|From):\s.+\n\s*(Enviado|Enviado el|Sent|Fecha|Date):\s/im,
];
const EMPIEZA_LA_FIRMA = [
  /^[ \t]*--[ \t]*$/m,
  /^\s*(Enviado desde mi|Sent from my|Obtener Outlook para|Get Outlook for)\b.*$/im,
];

const TOPE = 6000;

/** Gmail parte en dos líneas el «El lun, 3 nov … escribió:». */
const enUnaLinea = (t: string) =>
  t.replace(
    /^(\s*(?:El|On) [^\n]{5,150})\n([^\n]{0,120}(?:escribi[oó]|wrote):)/gim,
    '$1 $2',
  );

export const soloLoNuevo = (texto: string): string => {
  const t = enUnaLinea(
    texto.replace(/\r/g, '').replace(/[\u200b\u00a0]/g, ' '),
  );
  const corte = [...EMPIEZA_LO_CITADO, ...EMPIEZA_LA_FIRMA]
    .map((r) => t.search(r))
    // Un reenvío parte por lo citado: ahí está lo que mandó.
    .filter((i) => i > 0 && t.slice(0, i).trim().length > 0);
  return (corte.length ? t.slice(0, Math.min(...corte)) : t)
    .split('\n')
    .filter((l) => !/^\s*>/.test(l))
    .map((l) => l.replace(/[ \t]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, TOPE);
};

/** Las marcas con que cada programa separa lo citado y la firma. */
const BLOQUES = [
  /<(div|blockquote)[^>]*class="[^"]*gmail_(quote|signature|attr)[\s\S]*$/i,
  /<div[^>]*id="[^"]*(divRplyFwdMsg|appendonsend|ms-outlook-mobile-signature)[\s\S]*$/i,
];

/** Una fila corta queda en una línea, «Con desayuno · $364.000». La tabla que
 *  solo ordena la página, una celda bajo la otra. */
const CELDA_CORTA = 80;
const filasEnLinea = (html: string): string => {
  const TABLA = /<table\b(?:(?!<table\b)[\s\S])*?<\/table\s*>/gi;
  let h = html;
  // De la tabla de más adentro hacia afuera.
  for (let i = 0; i < 12 && TABLA.test(h); i++) {
    TABLA.lastIndex = 0;
    h = h.replace(TABLA, (tabla) =>
      tabla
        .split(/<\/tr\s*>/i)
        .map((fila) => {
          const celdas = fila
            .split(/<\/t[dh]\s*>/i)
            .map((c) => aTexto(c))
            .filter((c) => c.trim());
          const corta =
            celdas.length > 1 &&
            celdas.every((c) => c.length <= CELDA_CORTA && !c.includes('\n'));
          return corta
            ? `<p>${celdas.map((c) => enHtml(c.trim())).join(' · ')}</p>`
            : fila.replace(/<\/t[dh]\s*>/gi, '<br>');
        })
        .join('')
        .replace(/<\/?(table|tbody|thead|tfoot|tr|td|th)\b[^>]*>/gi, ''),
    );
  }
  return h;
};
const enHtml = (t: string) =>
  t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export const textoDelHtml = (html: string): string => {
  const sin = BLOQUES.reduce(
    (h, r) => {
      const corto = h.replace(r, '');
      return aTexto(corto).trim() ? corto : h;
    },
    html.replace(/<head[\s\S]*?<\/head>|<!--[\s\S]*?-->/gi, ''),
  );
  // El salto de línea del código html no es uno que se vea.
  return soloLoNuevo(
    aTexto(filasEnLinea(conTildes(sin.replace(/\s*\n\s*/g, ' ')))),
  );
};

const TILDES: Record<string, string> = {
  aacute: 'á',
  eacute: 'é',
  iacute: 'í',
  oacute: 'ó',
  uacute: 'ú',
  ntilde: 'ñ',
  uuml: 'ü',
  iexcl: '¡',
  iquest: '¿',
};
const conTildes = (html: string) =>
  html.replace(
    /&([aeioun](?:acute|tilde)|uuml|iexcl|iquest);/gi,
    (todo, n: string) => {
      const letra = TILDES[n.toLowerCase()];
      if (!letra) return todo;
      return n.charAt(0) === n.charAt(0).toUpperCase()
        ? letra.toUpperCase()
        : letra;
    },
  );
