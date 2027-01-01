import { anuncioDe } from './anuncio';
import type { Adjunto, MensajeQueLlega } from './entrada';
import { id, lista, obj } from './leer';

// LO QUE LLEGA DE WHATSAPP (doc 28 §27, 23-12-2026). Formatos leídos en la
// documentación oficial ese día. El aviso viene con otra forma que el de
// Messenger, y sale de aquí igual que los demás.

/** Un teléfono, como lo manda WhatsApp: solo números, con el país. Quien
 *  oculta el suyo llega con otro identificador (`US.1349…`). */
export const esTelefono = (contacto: string): boolean =>
  /^\d{8,15}$/.test(contacto);

/** El teléfono de quien escribe, si el canal lo da. */
export const telefonoDelChat = (
  c: { contacto_id_externo: string },
  canal: string,
): string | undefined =>
  canal === 'whatsapp' && esTelefono(c.contacto_id_externo)
    ? `+${c.contacto_id_externo}`
    : undefined;

const ARCHIVOS: Record<string, string> = {
  image: 'image',
  audio: 'audio',
  video: 'video',
  document: 'file',
  sticker: 'sticker',
};
/** No son mensajes: no cuentan como algo que responder. */
const SE_DEJAN_PASAR = new Set(['reaction', 'system']);

const texto = (v: unknown): string | null =>
  typeof v === 'string' && v.trim() ? v : null;

function loQueDice(tipo: string, m: Record<string, unknown>) {
  const cuerpo = obj(m[tipo]);
  if (ARCHIVOS[tipo]) {
    // El enlace que a veces trae vence en minutos: se pide con el id.
    const adjunto: Adjunto = { tipo: ARCHIVOS[tipo], url: null };
    const archivo = id(cuerpo.id);
    if (archivo) adjunto.id = archivo;
    return { texto: texto(cuerpo.caption), adjuntos: [adjunto] };
  }
  let dice: string | null = null;
  if (tipo === 'text') dice = texto(cuerpo.body);
  if (tipo === 'button') dice = texto(cuerpo.text);
  if (tipo === 'interactive')
    dice =
      texto(obj(cuerpo.button_reply).title) ??
      texto(obj(cuerpo.list_reply).title);
  if (tipo === 'location') {
    const [lat, lon] = [Number(cuerpo.latitude), Number(cuerpo.longitude)];
    dice = [
      'Ubicación:',
      texto(cuerpo.name),
      texto(cuerpo.address),
      Number.isFinite(lat) && Number.isFinite(lon)
        ? `https://maps.google.com/?q=${lat},${lon}`
        : null,
    ]
      .filter(Boolean)
      .join(' ');
  }
  if (tipo === 'contacts')
    dice = lista(m.contacts)
      .map((c) =>
        [
          'Contacto:',
          texto(obj(obj(c).name).formatted_name),
          texto(obj(lista(obj(c).phones)[0]).phone),
        ]
          .filter(Boolean)
          .join(' '),
      )
      .join('\n');
  // Lo que no se sabe leer se avisa: alguien tiene que mirarlo.
  return dice
    ? { texto: dice, adjuntos: [] }
    : { texto: null, adjuntos: [{ tipo: 'otro', url: null }] };
}

export const valores = (aviso: Record<string, unknown>) =>
  lista(aviso.entry)
    .flatMap((e) => lista(obj(e).changes))
    .map(obj)
    .flatMap((c) => {
      const valor = obj(c.value);
      const cuenta = id(obj(valor.metadata).phone_number_id);
      return cuenta ? [{ campo: id(c.field), cuenta, valor }] : [];
    });

const telefono = (v: unknown): string | null =>
  id(v)?.replace(/^\+/, '') || null;

/** Lo que manda el cliente (`messages`) y lo que sale del número por fuera
 *  de Eventia: desde la app del teléfono (`smb_message_echoes`) o por otra
 *  vía (`message_echoes`). */
export const mensajesDeWhatsapp = (
  aviso: Record<string, unknown>,
): MensajeQueLlega[] =>
  valores(aviso).flatMap(({ campo, cuenta, valor }) => {
    const sale = campo === 'smb_message_echoes' || campo === 'message_echoes';
    if (!sale && campo !== 'messages') return [];
    return lista(sale ? valor.message_echoes : valor.messages).flatMap(
      (x): MensajeQueLlega[] => {
        const m = obj(x);
        const mid = id(m.id);
        const contacto = sale
          ? (telefono(m.to) ?? id(m.to_user_id))
          : (id(m.from) ?? id(m.from_user_id));
        const tipo = id(m.type) ?? 'otro';
        if (!mid || !contacto || SE_DEJAN_PASAR.has(tipo)) return [];
        const quien = lista(valor.contacts)
          .map(obj)
          .find((c) => id(c.wa_id) === contacto || id(c.user_id) === contacto);
        const anuncio = sale ? null : anuncioDe(m.referral);
        const borrado = tipo === 'revoke';
        const corregido = obj(obj(m.edit).message);
        const queda =
          tipo === 'edit'
            ? loQueDice(id(corregido.type) ?? 'otro', corregido)
            : loQueDice(tipo, m);
        // Lo que corrige el equipo cambia el mensaje. Lo que corrige el
        // cliente entra como uno nuevo: alguien tiene que verlo.
        const editado = tipo === 'edit' && sale;
        if (tipo === 'edit' && !sale && queda.texto)
          queda.texto = `Corrigió su mensaje: ${queda.texto}`;
        const original = borrado
          ? id(obj(m.revoke).original_message_id)
          : editado
            ? id(obj(m.edit).original_message_id)
            : null;
        const segundos = Number(m.timestamp);
        return [
          {
            canal: 'whatsapp',
            cuenta,
            contacto,
            nombre:
              texto(obj(quien?.profile).name)?.trim().slice(0, 120) ?? null,
            id: original ?? mid,
            sentido: sale ? 'sale' : 'entra',
            texto: queda.texto,
            adjuntos: anuncio ? [anuncio, ...queda.adjuntos] : queda.adjuntos,
            enviadoEn: new Date(
              segundos > 0 ? segundos * 1000 : Date.now(),
            ).toISOString(),
            borrado,
            ...(editado ? { editado } : {}),
            app: null,
          },
        ];
      },
    );
  });

export type FalloDeWhatsapp = {
  cuenta: string;
  id: string;
  codigo: number | null;
};

/** WhatsApp acepta un mensaje y después puede avisar que no llegó. */
export const fallosDeWhatsapp = (cuerpo: unknown): FalloDeWhatsapp[] => {
  const aviso = obj(cuerpo);
  if (aviso.object !== 'whatsapp_business_account') return [];
  return valores(aviso).flatMap(({ cuenta, valor }) =>
    lista(valor.statuses)
      .map(obj)
      .flatMap((s) => {
        const mid = id(s.id);
        if (s.status !== 'failed' || !mid) return [];
        const codigo = Number(obj(lista(s.errors)[0]).code);
        return [
          { cuenta, id: mid, codigo: Number.isFinite(codigo) ? codigo : null },
        ];
      }),
  );
};

export type SalidaDeWhatsapp = {
  cuenta: string;
  contacto: string;
  id: string;
  enviadoEn: string;
};

/** Una plantilla la manda un sistema o una campaña: nadie contestó. */
const ES_PLANTILLA = /^(marketing|utility|authentication)/;

/** Cada mensaje que sale del número, lo mande quien lo mande. Meta avisa a
 *  quién y cuándo, pero no lo que dice (doc 28 §102). */
export const salidasDeWhatsapp = (cuerpo: unknown): SalidaDeWhatsapp[] => {
  const aviso = obj(cuerpo);
  if (aviso.object !== 'whatsapp_business_account') return [];
  return valores(aviso).flatMap(({ cuenta, valor }) =>
    lista(valor.statuses)
      .map(obj)
      .flatMap((s) => {
        const mid = id(s.id);
        const contacto = telefono(s.recipient_id) ?? id(s.recipient_user_id);
        const segundos = Number(s.timestamp);
        if (s.status !== 'sent' || !mid || !contacto || !(segundos > 0))
          return [];
        if (ES_PLANTILLA.test(id(obj(s.pricing).category) ?? '')) return [];
        const enviadoEn = new Date(segundos * 1000).toISOString();
        return [{ cuenta, contacto, id: mid, enviadoEn }];
      }),
  );
};
