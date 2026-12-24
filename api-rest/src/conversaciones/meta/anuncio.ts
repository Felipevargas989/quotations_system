import { Logger } from '@nestjs/common';
import type { Adjunto, MensajeQueLlega } from './entrada';
import { id, lista, obj } from './leer';

// EL ANUNCIO QUE RESPONDIÓ EL CLIENTE (doc 28 §39, 24-12-2026). Meta lo manda
// dentro del primer mensaje. Si esa persona ya tenía un chat, puede llegar solo,
// justo antes. Formatos leídos en la documentación oficial ese día.

const texto = (v: unknown): string | null =>
  typeof v === 'string' && v.trim() ? v.trim().slice(0, 200) : null;
const foto = (...v: unknown[]): string | null =>
  v.find((x): x is string => typeof x === 'string' && /^https:/.test(x)) ??
  null;

/** El `referral` de Messenger, de Instagram o de WhatsApp. */
export function anuncioDe(referral: unknown): Adjunto | null {
  const r = obj(referral);
  // También hay `referral` de un enlace o de un producto: no son anuncios.
  if (
    String(r.source ?? r.source_type)
      .toLowerCase()
      .slice(0, 2) !== 'ad'
  )
    return null;
  const c = obj(r.ads_context_data);
  return {
    tipo: 'anuncio',
    titulo: texto(c.ad_title) ?? texto(r.headline) ?? texto(r.body),
    url: foto(c.photo_url, c.video_url, r.image_url, r.thumbnail_url),
  };
}

const HASTA_MS = 60 * 60_000;
const TOPE = 500;

/** El anuncio que llegó solo se guarda hasta el mensaje siguiente. */
export class AnunciosSueltos {
  private readonly logger = new Logger(AnunciosSueltos.name);
  private readonly sueltos = new Map<string, { a: Adjunto; hasta: number }>();

  /** Los mensajes del aviso, con el anuncio que venía aparte. */
  poner(cuerpo: unknown, mensajes: MensajeQueLlega[]): MensajeQueLlega[] {
    const partes = partesDelAviso(cuerpo);
    if (partes) this.logger.log(`aviso de Messenger: ${partes}`);
    for (const e of lista(obj(cuerpo).entry).map(obj))
      for (const m of lista(e.messaging).map(obj)) {
        const a = anuncioDe(m.referral);
        const de = id(obj(m.sender).id);
        if (!a || !de) continue;
        if (this.sueltos.size >= TOPE) this.sueltos.clear();
        this.sueltos.set(`${id(e.id)}:${de}`, {
          a,
          hasta: Date.now() + HASTA_MS,
        });
      }
    return mensajes.map((m) => {
      const llave = `${m.cuenta}:${m.contacto}`;
      const suelto = this.sueltos.get(llave);
      if (!suelto || m.sentido !== 'entra') return m;
      this.sueltos.delete(llave);
      const ya = m.adjuntos.some((a) => a.tipo === 'anuncio');
      return ya || suelto.hasta < Date.now()
        ? m
        : { ...m, adjuntos: [suelto.a, ...m.adjuntos] };
    });
  }
}

/** Qué partes trae un aviso de Messenger, sin su contenido: sirve para saber
 *  si Meta mandó el anuncio. */
const partesDelAviso = (cuerpo: unknown): string =>
  lista(obj(cuerpo).entry)
    .flatMap((e) => lista(obj(e).messaging))
    .map(obj)
    .filter((m) => m.message || m.referral || m.postback)
    .map((m) => [...Object.keys(m), ...Object.keys(obj(m.message))].join(','))
    .join(' | ');
