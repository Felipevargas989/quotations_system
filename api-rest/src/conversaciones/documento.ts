/** Lo que sale con un mensaje: un PDF o una foto (doc 28 §87). */
export interface Documento {
  nombre: string;
  contenido: Buffer;
  /** Sin él, es un PDF. */
  mime?: MimeQueSale;
  /** Ya está en la carpeta del chat: no hace falta otra copia. */
  ruta?: string;
}

export type MimeQueSale = 'application/pdf' | 'image/jpeg' | 'image/png';

export const mimeDelDocumento = (d: Pick<Documento, 'mime'>): MimeQueSale =>
  d.mime ?? 'application/pdf';

export const esFoto = (d: Pick<Documento, 'mime'>): boolean =>
  mimeDelDocumento(d) !== 'application/pdf';

/** Por cómo empieza el archivo, no por su nombre: eso lo elige quien lo sube. */
export const mimePorDentro = (b: Buffer): MimeQueSale | null => {
  if (b.subarray(0, 1024).includes('%PDF-')) return 'application/pdf';
  if (b.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])))
    return 'image/jpeg';
  if (b.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47])))
    return 'image/png';
  return null;
};

const EXTENSION: Record<MimeQueSale, string> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
};

/** El nombre con que lo recibe el cliente: sin nada que un canal rechace. */
export const nombreDeArchivo = (
  nombre: string,
  mime: MimeQueSale = 'application/pdf',
): string =>
  `${
    nombre
      .replace(/\.(pdf|jpe?g|png)$/i, '')
      .replace(/[^\p{L}\p{N} ._-]+/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 80) || (mime === 'application/pdf' ? 'Documento' : 'Foto')
  }.${EXTENSION[mime]}`;
