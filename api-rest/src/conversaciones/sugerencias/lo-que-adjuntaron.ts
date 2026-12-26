import type Anthropic from '@anthropic-ai/sdk';
import { paginasDelPdf } from 'src/oportunidades/comparacion/que-leer';
import type { Mensaje, Nota } from '../conversaciones.repository';
import { mimePorDentro } from '../documento';

// LAS FOTOS, LOS PDF Y LAS NOTAS INTERNAS QUE LEE BELIA (doc 28 §89). Así,
// cuando una persona contestó algo y le deja el chat, sigue el hilo sabiendo
// lo que pasó. Lee solo lo de ese chat y solo lo último: cada archivo se paga
// en cada respuesta.

const TOPE_DE_ARCHIVOS = 3;
/** Más atrás ya no es de lo que se está hablando. */
const ENTRE_LOS_ULTIMOS = 20;
const TOPE_DE_BYTES = 3.5 * 1024 * 1024;
const TOPE_DE_PAGINAS = 5;
const TOPE_DE_NOTAS = 10;

type MimeDeFoto = 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif';

export interface ArchivoLeido {
  ruta: string;
  /** Lo mandamos nosotros: el cliente ya lo tiene. */
  nuestro: boolean;
  bloque: Anthropic.ImageBlockParam | Anthropic.DocumentBlockParam;
}

/** Los últimos que mandó el cliente o una persona. Los PDF que manda Bela ya
 *  los conoce: son sus respuestas guardadas. */
export const cualesLeer = (mensajes: Mensaje[]): string[] =>
  mensajes
    .filter((m) => m.estado !== 'fallo' && m.estado !== 'borrado')
    .slice(-ENTRE_LOS_ULTIMOS)
    .filter((m) => m.autor !== 'belia')
    .flatMap((m) => m.adjuntos)
    .filter((a) => a.ruta && (a.tipo === 'image' || a.tipo === 'file'))
    .slice(-TOPE_DE_ARCHIVOS)
    .map((a) => a.ruta!);

const fotoPorDentro = (b: Buffer): MimeDeFoto | null => {
  const mime = mimePorDentro(b);
  if (mime && mime !== 'application/pdf') return mime;
  if (b.toString('latin1', 0, 4) === 'GIF8') return 'image/gif';
  return b.toString('latin1', 0, 4) === 'RIFF' &&
    b.toString('latin1', 8, 12) === 'WEBP'
    ? 'image/webp'
    : null;
};

const elBloque = async (b: Buffer): Promise<ArchivoLeido['bloque'] | null> => {
  if (b.length > TOPE_DE_BYTES) return null;
  const data = b.toString('base64');
  const media_type = fotoPorDentro(b);
  if (media_type)
    return { type: 'image', source: { type: 'base64', media_type, data } };
  return mimePorDentro(b) === 'application/pdf' &&
    (await paginasDelPdf(b)) <= TOPE_DE_PAGINAS
    ? {
        type: 'document',
        source: { type: 'base64', media_type: 'application/pdf', data },
      }
    : null;
};

/** El que no se puede abrir queda afuera: se atiende igual, sin él. */
export const leerArchivos = async (
  mensajes: Mensaje[],
  bajar: (ruta: string) => Promise<Buffer>,
): Promise<ArchivoLeido[]> =>
  (
    await Promise.all(
      cualesLeer(mensajes).map(async (ruta) => {
        const bloque = await bajar(ruta)
          .then(elBloque)
          .catch(() => null);
        const nuestro = mensajes.some(
          (m) =>
            m.sentido === 'sale' && m.adjuntos.some((a) => a.ruta === ruta),
        );
        return bloque && { ruta, nuestro, bloque };
      }),
    )
  ).filter((a): a is ArchivoLeido => !!a);

/** Cada archivo con su número, y al final la conversación que lo nombra. */
export const conSusArchivos = (
  conversacion: string,
  archivos: ArchivoLeido[],
): Anthropic.MessageParam['content'] =>
  archivos.length
    ? [
        ...archivos.flatMap(({ bloque }, i) => [
          { type: 'text' as const, text: `Archivo ${String(i + 1)}:` },
          bloque,
        ]),
        { type: 'text', text: conversacion },
      ]
    : conversacion;

/** El monto que leyó en un comprobante nuestro sí se puede decir. */
export const montoDeLoNuestro = (
  monto: number | undefined,
  archivos: ArchivoLeido[],
): number[] => (monto && archivos.some((a) => a.nuestro) ? [monto] : []);

export const notasParaBelia = (
  notas: Nota[],
  cuando: (d: Date) => string,
): { cuando: string; nota: string }[] =>
  notas.slice(-TOPE_DE_NOTAS).map((n) => ({
    cuando: cuando(new Date(n.created_at)),
    nota: n.texto,
  }));

const PALABRAS_SEGUIDAS = 7;
const palabras = (t: string) =>
  t
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .match(/[\p{L}\p{N}]+/gu) ?? [];

/** La red del motor: una nota interna copiada, o un RUT, no sale sin que
 *  alguien lo mire. */
export const loPrivadoQueSale = (
  texto: string,
  notas: string[],
  sabe: string,
): string[] => {
  const suyas = ` ${palabras(texto).join(' ')} `;
  const copia = notas.some((n) => {
    const p = palabras(n);
    return p.some(
      (_, i) =>
        i + PALABRAS_SEGUIDAS <= p.length &&
        suyas.includes(` ${p.slice(i, i + PALABRAS_SEGUIDAS).join(' ')} `),
    );
  });
  const rut = (texto.match(/\b\d{1,2}\.?\d{3}\.?\d{3}-[\dk]\b/gi) ?? []).some(
    (r) => !sabe.includes(r),
  );
  return [
    ...(copia ? ['repite una nota interna'] : []),
    ...(rut ? ['lleva un RUT'] : []),
  ];
};
