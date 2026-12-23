import { Injectable } from '@nestjs/common';
import type { TipoDeCanal } from './entrada';
import { id, lista, obj } from './leer';
import { esTelefono } from './whatsapp';

const API = 'https://graph.facebook.com/v27.0';
const TOPE_MS = 10_000;

/** Meta contestó que no, con su motivo en palabras de la casa. */
export class ErrorDeMeta extends Error {
  constructor(
    mensaje: string,
    readonly codigo: number | null = null,
  ) {
    super(mensaje);
  }
}

/** Lo que dijo Meta, para quien atiende (códigos de su documentación). */
export function explicarErrorDeMeta(codigo?: number, sub?: number): string {
  if (
    codigo === 131047 ||
    (codigo === 10 && [2534022, 2018278, 2018065].includes(sub ?? 0))
  )
    return 'Pasaron más de 24 horas desde el último mensaje del cliente y Meta ya no deja responder por aquí.';
  if (codigo === 190)
    return 'La llave del canal venció. Hay que volver a conectar el canal.';
  if (codigo === 131026)
    return 'WhatsApp no pudo entregarlo: puede que ese número ya no use WhatsApp.';
  if (codigo === 551 || codigo === 200)
    return 'Esta persona no está recibiendo mensajes, o falta un permiso en Meta.';
  if ([4, 613, 130429, 131056].includes(codigo ?? 0))
    return 'Meta pidió esperar: son demasiados mensajes seguidos. Prueba en unos minutos.';
  return `Meta no aceptó el mensaje${codigo ? ` (código ${codigo})` : ''}.`;
}

export type PaginaConectable = {
  id: string;
  nombre: string;
  instagram: { id: string; nombre: string } | null;
};

/** La conversación con Meta. La llave va siempre en la cabecera, nunca en
 *  la dirección: las direcciones quedan en los registros. */
@Injectable()
export class MetaClient {
  private async pedir<T>(
    llave: string,
    ruta: string,
    cuerpo?: unknown,
  ): Promise<T> {
    let respuesta: Response;
    try {
      respuesta = await fetch(`${API}${ruta}`, {
        method: cuerpo === undefined ? 'GET' : 'POST',
        headers: {
          Authorization: `Bearer ${llave}`,
          'Content-Type': 'application/json',
        },
        body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
        signal: AbortSignal.timeout(TOPE_MS),
      });
    } catch {
      throw new ErrorDeMeta(
        'Meta no contestó. El mensaje puede haber salido igual: revísalo antes de repetirlo.',
      );
    }
    const json = (await respuesta.json().catch(() => ({}))) as {
      error?: { code?: number; error_subcode?: number };
    };
    if (!respuesta.ok || json.error)
      throw new ErrorDeMeta(
        explicarErrorDeMeta(json.error?.code, json.error?.error_subcode),
        json.error?.code ?? null,
      );
    return json as T;
  }

  /** Manda un texto y devuelve el id del mensaje. */
  async enviar(
    llave: string,
    paginaId: string,
    contacto: string,
    texto: string,
  ): Promise<string> {
    const r = await this.pedir<{ message_id?: string }>(
      llave,
      `/${encodeURIComponent(paginaId)}/messages`,
      {
        recipient: { id: contacto },
        messaging_type: 'RESPONSE',
        message: { text: texto },
      },
    );
    if (!r.message_id) throw new ErrorDeMeta('Meta no confirmó el mensaje.');
    return r.message_id;
  }

  // ---- WhatsApp (doc 28 §27) ----
  // Nunca `/register`: el número ya está registrado y lo usa otro sistema.

  async enviarWhatsapp(
    llave: string,
    numeroId: string,
    contacto: string,
    texto: string,
  ): Promise<string> {
    const r = await this.pedir<{ messages?: { id?: string }[] }>(
      llave,
      `/${encodeURIComponent(numeroId)}/messages`,
      {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        ...(esTelefono(contacto) ? { to: contacto } : { recipient: contacto }),
        type: 'text',
        text: { body: texto },
      },
    );
    const mid = r.messages?.[0]?.id;
    if (!mid) throw new ErrorDeMeta('Meta no confirmó el mensaje.');
    return mid;
  }

  /** El número, si es de esa cuenta. */
  async numeroDeWhatsapp(
    llave: string,
    cuenta: string,
    numeroId: string,
  ): Promise<{ id: string; nombre: string } | null> {
    const r = await this.pedir<{
      data?: {
        id: string;
        display_phone_number?: string;
        verified_name?: string;
      }[];
    }>(llave, `/${encodeURIComponent(cuenta)}/phone_numbers?limit=100`);
    const n = r.data?.find((x) => x.id === numeroId);
    return n
      ? {
          id: n.id,
          nombre:
            [n.verified_name, n.display_phone_number]
              .filter(Boolean)
              .join(' · ') || 'WhatsApp',
        }
      : null;
  }

  /** Suma a Eventia a los que reciben los avisos de la cuenta. Falso si
   *  otro sistema que estaba conectado ya no figura igual que antes. */
  async suscribirWhatsapp(
    llave: string,
    cuenta: string,
    propia: string,
  ): Promise<boolean> {
    const ruta = `/${encodeURIComponent(cuenta)}/subscribed_apps`;
    const conectadas = async () =>
      new Map(
        lista((await this.pedir<{ data?: unknown }>(llave, ruta)).data).map(
          (x) => [
            id(obj(obj(x).whatsapp_business_api_data).id) ?? '',
            id(obj(x).override_callback_uri),
          ],
        ),
      );
    const antes = await conectadas();
    // Ya está: no se toca nada.
    if (propia && antes.has(propia)) return true;
    await this.pedir(llave, ruta, {});
    const despues = await conectadas();
    return [...antes].every(
      ([app, destino]) => despues.has(app) && despues.get(app) === destino,
    );
  }

  /** El enlace de un archivo: dura 5 minutos y se baja con la llave. */
  async enlaceDelArchivo(
    llave: string,
    archivo: string,
  ): Promise<string | null> {
    const r = await this.pedir<{ url?: string }>(
      llave,
      `/${encodeURIComponent(archivo)}`,
    );
    return r.url ?? null;
  }

  /** La página dueña de la llave y su Instagram, si lo tiene unido. */
  async pagina(llave: string): Promise<PaginaConectable> {
    const r = await this.pedir<{
      id: string;
      name: string;
      instagram_business_account?: { id: string; username?: string };
    }>(llave, '/me?fields=id,name,instagram_business_account{id,username}');
    const ig = r.instagram_business_account;
    return {
      id: r.id,
      nombre: r.name,
      instagram: ig
        ? { id: ig.id, nombre: ig.username ? `@${ig.username}` : r.name }
        : null,
    };
  }

  /** Le pide a Meta que avise los mensajes de esta página. */
  async suscribir(llave: string, paginaId: string): Promise<void> {
    await this.pedir(
      llave,
      `/${encodeURIComponent(paginaId)}/subscribed_apps`,
      { subscribed_fields: ['messages', 'message_echoes'] },
    );
  }

  async nombreDe(
    llave: string,
    tipo: TipoDeCanal,
    contacto: string,
  ): Promise<string | null> {
    const campos =
      tipo === 'instagram' ? 'name,username' : 'first_name,last_name';
    const r = await this.pedir<{
      name?: string;
      username?: string;
      first_name?: string;
      last_name?: string;
    }>(llave, `/${encodeURIComponent(contacto)}?fields=${campos}`);
    const nombre =
      tipo === 'instagram'
        ? r.name || (r.username ? `@${r.username}` : '')
        : [r.first_name, r.last_name].filter(Boolean).join(' ');
    return nombre.trim().slice(0, 120) || null;
  }
}
