import { randomUUID } from 'crypto';
import type { AdjuntoDeOutlook } from 'src/quotations/seguimiento/outlook';
import { mimeDelDocumento, type Documento } from '../documento';

/** Un encabezado con tildes viaja codificado (RFC 2047), en trozos cortos. */
export const encabezado = (texto: string): string => {
  const limpio = texto.replace(/[\r\n]+/g, ' ').trim();
  // eslint-disable-next-line no-control-regex
  if (/^[\x00-\x7f]*$/.test(limpio)) return limpio;
  const trozos: string[] = [];
  let va = '';
  for (const letra of limpio) {
    if (Buffer.byteLength(va + letra) > 42) {
      trozos.push(va);
      va = '';
    }
    va += letra;
  }
  return [...trozos, va]
    .map((t) => `=?UTF-8?B?${Buffer.from(t).toString('base64')}?=`)
    .join('\r\n ');
};

const direccion = (d: string) => {
  const m = /^(.*?)\s*<([^<>]+)>$/.exec(d.replace(/[\r\n]+/g, ' '));
  return m ? `${encabezado(m[1])} <${m[2]}>` : d.replace(/[\r\n]+/g, '');
};

const enLineas = (b64: string) => b64.replace(/(.{76})/g, '$1\r\n');

const conjunto = (tipo: string, partes: string[]) => {
  const corte = `eventia-${randomUUID()}`;
  return [
    `Content-Type: multipart/${tipo}; boundary="${corte}"`,
    '',
    ...partes.map((p) => `--${corte}\r\n${p}`),
    `--${corte}--`,
  ].join('\r\n');
};

const adjunto = (a: AdjuntoDeOutlook, como: 'inline' | 'attachment') =>
  [
    `Content-Type: ${a.contentType}; name="${encabezado(a.name)}"`,
    'Content-Transfer-Encoding: base64',
    `Content-Disposition: ${como}; filename="${encabezado(a.name)}"`,
    ...(a.contentId ? [`Content-ID: <${a.contentId}>`] : []),
    '',
    enLineas(a.contentBytes),
  ].join('\r\n');

/** El correo entero para Gmail: el texto con la firma y su logo, y el PDF. */
export const armarMime = (c: {
  de: string;
  para: string;
  copia?: string[];
  asunto: string;
  enRespuestaA?: string;
  referencias?: string;
  html: string;
  imagenes: AdjuntoDeOutlook[];
  pdf?: Documento;
}): Buffer => {
  const cuerpo = conjunto('related', [
    [
      'Content-Type: text/html; charset=UTF-8',
      'Content-Transfer-Encoding: base64',
      '',
      enLineas(Buffer.from(c.html).toString('base64')),
    ].join('\r\n'),
    ...c.imagenes.map((i) => adjunto(i, 'inline')),
  ]);
  const referencias = [c.referencias, c.enRespuestaA]
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ');
  return Buffer.from(
    [
      `From: ${direccion(c.de)}`,
      `To: ${direccion(c.para)}`,
      ...(c.copia?.length ? [`Cc: ${c.copia.map(direccion).join(', ')}`] : []),
      `Subject: ${encabezado(c.asunto)}`,
      ...(c.enRespuestaA ? [`In-Reply-To: ${c.enRespuestaA}`] : []),
      ...(referencias ? [`References: ${referencias}`] : []),
      'MIME-Version: 1.0',
      c.pdf
        ? conjunto('mixed', [
            cuerpo,
            adjunto(
              {
                name: c.pdf.nombre,
                contentType: mimeDelDocumento(c.pdf),
                contentBytes: c.pdf.contenido.toString('base64'),
              },
              'attachment',
            ),
          ])
        : cuerpo,
    ].join('\r\n'),
  );
};
