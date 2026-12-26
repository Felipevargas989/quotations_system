import { createHmac, timingSafeEqual } from 'crypto';
import { anuncioDe } from './anuncio';
import { id, lista, obj } from './leer';
import { mensajesDeWhatsapp } from './whatsapp';

// LO QUE LLEGA DE META (doc 28 §4, 21-12-2026). Traduce un aviso de
// Messenger o de Instagram a la forma única de Eventia. Formatos leídos en
// la documentación oficial el 21-12-2026.

/** `X-Hub-Signature-256: sha256=<hex>`: HMAC del cuerpo CRUDO con el
 *  secreto de la app. Meta escapa las tildes (\u00e4) antes de firmar y así
 *  mismo las manda: por eso se firma lo que llegó, sin reinterpretarlo. */
export function verificarFirmaMeta(
  secreto: string,
  cuerpoCrudo: Buffer,
  firma: string | undefined,
): boolean {
  if (!secreto || !firma) return false;
  const esperada = Buffer.from(
    `sha256=${createHmac('sha256', secreto).update(cuerpoCrudo).digest('hex')}`,
  );
  const dada = Buffer.from(firma);
  return dada.length === esperada.length && timingSafeEqual(dada, esperada);
}

export type TipoDeCanal =
  | 'messenger'
  | 'instagram'
  | 'whatsapp'
  | 'correo'
  | 'prueba';

export type Adjunto = {
  tipo: string;
  /** El enlace de Meta: vence. */
  url: string | null;
  /** WhatsApp no manda un enlace: con este id se pide (dura 7 días). */
  id?: string;
  /** De un anuncio: cómo se llama (doc 28 §39). */
  titulo?: string | null;
  /** Está en el correo: se baja recién al abrirlo (doc 28 §78). */
  delCorreo?: true;
  /** La copia en el depósito privado (doc 28 §16). No sale del motor. */
  ruta?: string;
};

export type MensajeQueLlega = {
  canal: Exclude<TipoDeCanal, 'prueba'>;
  /** La página, la cuenta de Instagram o el número que recibe. */
  cuenta: string;
  /** La persona de afuera. */
  contacto: string;
  /** WhatsApp lo trae en el aviso; en los demás se pide aparte. */
  nombre?: string | null;
  id: string;
  sentido: 'entra' | 'sale';
  texto: string | null;
  adjuntos: Adjunto[];
  enviadoEn: string;
  borrado: boolean;
  /** Corrige el texto de uno que ya salió. */
  editado?: boolean;
  /** La app que lo mandó, en un eco. */
  app: string | null;
};

const NOMBRE_DEL_ADJUNTO: Record<string, string> = {
  image: 'Foto',
  sticker: 'Sticker',
  audio: 'Audio',
  video: 'Video',
  file: 'Archivo',
  story_mention: 'Mención en una historia',
  anuncio: 'Anuncio',
  ig_post: 'Publicación',
  ig_reel: 'Reel',
  share: 'Publicación',
};

export const nombreDelAdjunto = (tipo: string): string =>
  NOMBRE_DEL_ADJUNTO[tipo] ?? 'Adjunto';

/** Lo que la pantalla necesita: el enlace se pide aparte. */
export const paraLaPantalla = ({
  tipo,
  titulo,
  url,
  ruta,
  delCorreo,
}: Adjunto) => ({
  tipo,
  titulo,
  se_abre: Boolean(ruta ?? url ?? delCorreo),
});

/** La línea que se ve en la bandeja. */
export const resumenDe = (texto: string | null, adjuntos: Adjunto[]): string =>
  (texto?.trim() || adjuntos.map((a) => nombreDelAdjunto(a.tipo)).join(', '))
    .replace(/\s+/g, ' ')
    .slice(0, 140) || 'Mensaje sin texto';

/** El pulgar azul de Messenger, en sus tres tamaños. */
const PULGAR = new Set([
  '369239263222822',
  '369239343222814',
  '369239383222810',
]);

/** Messenger manda un sticker dos veces: como foto y como sticker. Y el pulgar
 *  es un «👍», no un archivo (doc 28 §66). */
const sinRepetirElSticker = (adjuntos: unknown[]) => {
  const deSticker = (a: unknown) => obj(obj(a).payload).sticker_id;
  const stickers = adjuntos.filter((a) => deSticker(a) != null);
  if (!stickers.length) return { adjuntos, pulgar: false };
  const pulgar = stickers.some((a) => PULGAR.has(String(deSticker(a))));
  const otros = adjuntos.filter(
    (a) => deSticker(a) == null && obj(a).type !== 'sticker',
  );
  return {
    adjuntos: pulgar
      ? otros
      : [{ type: 'sticker', payload: obj(stickers[0]).payload }, ...otros],
    pulgar,
  };
};

/** Los mensajes de un aviso. Lo que no es un mensaje (lecturas,
 *  reacciones, entregas) se deja pasar en silencio. */
export function mensajesDelAviso(cuerpo: unknown): MensajeQueLlega[] {
  const aviso = obj(cuerpo);
  if (aviso.object === 'whatsapp_business_account')
    return mensajesDeWhatsapp(aviso);
  const canal =
    aviso.object === 'page'
      ? 'messenger'
      : aviso.object === 'instagram'
        ? 'instagram'
        : null;
  if (!canal) return [];

  return lista(aviso.entry).flatMap((e) => {
    const entrada = obj(e);
    const cuenta = id(entrada.id);
    if (!cuenta) return [];
    return lista(entrada.messaging).flatMap((m): MensajeQueLlega[] => {
      const evento = obj(m);
      const mensaje = obj(evento.message);
      const mid = id(mensaje.mid);
      const de = id(obj(evento.sender).id);
      const para = id(obj(evento.recipient).id);
      if (!mid || !de || !para) return [];

      // Un eco es lo que mandó la propia cuenta: la persona es quien recibe.
      const sale = mensaje.is_echo === true || de === cuenta;
      const contacto = sale ? para : de;
      if (contacto === cuenta) return [];

      const queda = sinRepetirElSticker(lista(mensaje.attachments));
      const adjuntos = queda.adjuntos.map((a): Adjunto => {
        const url = obj(obj(a).payload).url;
        return {
          tipo: id(obj(a).type) ?? 'otro',
          // Se muestra como enlace: solo https.
          url:
            typeof url === 'string' && url.startsWith('https://') ? url : null,
        };
      });
      if (mensaje.is_unsupported === true && !adjuntos.length)
        adjuntos.push({ tipo: 'otro', url: null });
      const anuncio = sale ? null : anuncioDe(mensaje.referral);
      if (anuncio) adjuntos.unshift(anuncio);

      const hora = Number(evento.timestamp);
      return [
        {
          canal,
          cuenta,
          contacto,
          id: mid,
          sentido: sale ? 'sale' : 'entra',
          texto:
            typeof mensaje.text === 'string'
              ? mensaje.text
              : queda.pulgar
                ? '👍'
                : null,
          adjuntos,
          enviadoEn: new Date(
            Number.isFinite(hora) && hora > 0 ? hora : Date.now(),
          ).toISOString(),
          borrado: mensaje.is_deleted === true,
          app: id(mensaje.app_id),
        },
      ];
    });
  });
}
