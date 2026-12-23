import type { Adjunto, MensajeQueLlega } from './entrada';
import { id, lista, obj } from './leer';

// LO QUE LLEGA DE WHATSAPP (doc 28 §27, 23-12-2026). Formatos leídos en la
// documentación oficial ese día. El aviso viene con otra forma que el de
// Messenger, y sale de aquí igual que los demás.

/** Un teléfono, como lo manda WhatsApp: solo números, con el país. Quien
 *  oculta el suyo llega con otro identificador (`US.1349…`). */
export const esTelefono = (contacto: string): boolean =>
  /^\d{8,15}$/.test(contacto);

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

const valores = (aviso: Record<string, unknown>) =>
  lista(aviso.entry)
    .flatMap((e) => lista(obj(e).changes))
    .map(obj)
    .filter((c) => c.field === 'messages')
    .flatMap((c) => {
      const valor = obj(c.value);
      const cuenta = id(obj(valor.metadata).phone_number_id);
      return cuenta ? [{ cuenta, valor }] : [];
    });

export const mensajesDeWhatsapp = (
  aviso: Record<string, unknown>,
): MensajeQueLlega[] =>
  valores(aviso).flatMap(({ cuenta, valor }) =>
    lista(valor.messages).flatMap((x): MensajeQueLlega[] => {
      const m = obj(x);
      const mid = id(m.id);
      const contacto = id(m.from) ?? id(m.from_user_id);
      const tipo = id(m.type) ?? 'otro';
      if (!mid || !contacto || SE_DEJAN_PASAR.has(tipo)) return [];
      const quien = lista(valor.contacts)
        .map(obj)
        .find((c) => id(c.wa_id) === contacto || id(c.user_id) === contacto);
      const borrado = tipo === 'revoke';
      const segundos = Number(m.timestamp);
      return [
        {
          canal: 'whatsapp',
          cuenta,
          contacto,
          nombre: texto(obj(quien?.profile).name)?.trim().slice(0, 120) ?? null,
          id: (borrado && id(obj(m.revoke).original_message_id)) || mid,
          sentido: 'entra',
          ...loQueDice(tipo, m),
          enviadoEn: new Date(
            segundos > 0 ? segundos * 1000 : Date.now(),
          ).toISOString(),
          borrado,
          app: null,
        },
      ];
    }),
  );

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
