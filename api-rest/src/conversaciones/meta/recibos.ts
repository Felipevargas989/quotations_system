import type { TipoDeCanal } from './entrada';
import { id, lista, obj } from './leer';
import { valores } from './whatsapp';

// ENTREGADO Y LEÍDO (doc 28 §68, 25-12-2026). Formatos leídos en la
// documentación oficial ese día. Cada canal lo avisa a su manera.

export type Recibo = {
  canal: Exclude<TipoDeCanal, 'prueba'>;
  /** La página, la cuenta de Instagram o el número. */
  cuenta: string;
  leido: boolean;
  /** Cuándo pasó. */
  cuando: string;
} & (
  | { /** WhatsApp: ese mensaje. */ id: string; contacto?: undefined }
  | {
      /** Messenger e Instagram: todo lo mandado a esa persona hasta ahí. */
      contacto: string;
      hasta: { fecha: string } | { id: string };
      id?: undefined;
    }
);

const fecha = (milisegundos: number): string =>
  new Date(milisegundos > 0 ? milisegundos : Date.now()).toISOString();

const deWhatsapp = (aviso: Record<string, unknown>): Recibo[] =>
  valores(aviso).flatMap(({ cuenta, valor }) =>
    lista(valor.statuses)
      .map(obj)
      .flatMap((s): Recibo[] => {
        const mid = id(s.id);
        // `played`: escuchó el audio.
        const leido = s.status === 'read' || s.status === 'played';
        if (!mid || (!leido && s.status !== 'delivered')) return [];
        // Aquí la hora viene en segundos.
        const cuando = fecha(Number(s.timestamp) * 1000);
        return [{ canal: 'whatsapp', cuenta, id: mid, leido, cuando }];
      }),
  );

/** Los avisos de entrega y de lectura. */
export function recibosDelAviso(cuerpo: unknown): Recibo[] {
  const aviso = obj(cuerpo);
  if (aviso.object === 'whatsapp_business_account') return deWhatsapp(aviso);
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
    return lista(entrada.messaging).flatMap((m): Recibo[] => {
      const evento = obj(m);
      const contacto = id(obj(evento.sender).id);
      if (!contacto || contacto === cuenta) return [];
      const lectura = obj(evento.read);
      const leido = Boolean(evento.read);
      const marca = Number(
        leido ? lectura.watermark : obj(evento.delivery).watermark,
      );
      const mid = id(lectura.mid);
      const hasta =
        marca > 0 ? { fecha: fecha(marca) } : mid ? { id: mid } : null;
      if (!hasta) return [];
      const cuando = fecha(Number(evento.timestamp) || marca);
      return [{ canal, cuenta, contacto, hasta, leido, cuando }];
    });
  });
}
