import { Injectable, Logger } from '@nestjs/common';
import { esFoto, mimeDelDocumento, type Documento } from '../documento';
import type { DeLaPagina } from '../respuestas-automaticas';
import { enPartes, MAXIMO_DE_INSTAGRAM } from './en-partes';
import type { TipoDeCanal } from './entrada';
import { id, lista, obj } from './leer';
import { esTelefono } from './whatsapp';

const API = 'https://graph.facebook.com/v27.0';
const TOPE_MS = 10_000;
/** Subir un PDF toma más que mandar un texto. */
const TOPE_DE_SUBIDA_MS = 60_000;
/** Lo que cabe en el texto que acompaña un documento. */
const TOPE_DEL_PIE = 1024;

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
export function explicarErrorDeMeta(
  codigo?: number,
  sub?: number,
  mensaje?: string,
): string {
  // Viene sin subcódigo: solo el texto nombra el permiso (doc 28 §60).
  if (codigo === 10 && mensaje?.includes('pages_messaging'))
    return 'La llave de Facebook de este canal no sirve para escribirles a los clientes. Hay que volver a conectar la página con la llave de Messenger, en Canales.';
  if (
    codigo === 131047 ||
    (codigo === 10 && [2534022, 2018278, 2018065].includes(sub ?? 0))
  )
    return 'Pasaron más de 24 horas desde el último mensaje del cliente y Meta ya no deja responder por aquí.';
  if (codigo === 190)
    return 'La llave del canal venció. Hay que volver a conectar el canal.';
  if (codigo === 131026)
    return 'WhatsApp no pudo entregarlo: puede que ese número ya no use WhatsApp.';
  if (codigo === 132001)
    return 'WhatsApp no deja escribir primero sin una plantilla. Escríbele «aviso» a Bela desde ese teléfono y sale completo.';
  if (codigo === 131042)
    return 'WhatsApp no lo mandó: falta una tarjeta de pago en la cuenta de WhatsApp de Meta.';
  if (codigo === 131049)
    return 'WhatsApp decidió no entregarle este mensaje por ahora: ya recibió varios de otras empresas. Prueba en un día o dos.';
  if (codigo === 132015 || codigo === 132016)
    return 'Meta pausó esa plantilla. Hay que revisarla en WhatsApp Manager.';
  if (codigo === 551 || codigo === 200)
    return 'Esta persona no está recibiendo mensajes, o falta un permiso en Meta.';
  if (codigo === 10 && sub === 2018300)
    return 'Otra aplicación conectada a Facebook tiene tomado este chat (puede ser el agente de Meta). Contéstale desde la bandeja de Facebook.';
  if (codigo === 10 && sub === 1893063)
    return 'Facebook le restringió por un tiempo los mensajes a la página. Revísalo en la calidad de la página.';
  if (codigo === 10 && sub === 2018108)
    return 'Esta persona no puede recibir mensajes por ahora.';
  if ([4, 613, 130429, 131056].includes(codigo ?? 0))
    return 'Meta pidió esperar: son demasiados mensajes seguidos. Prueba en unos minutos.';
  const cual = codigo
    ? ` (código ${codigo}${sub ? `, detalle ${sub}` : ''})`
    : '';
  return `Meta no aceptó el mensaje${cual}.`;
}

export type PaginaConectable = {
  id: string;
  nombre: string;
  /** La de la página: puede salir de una llave de usuario del sistema. */
  llave: string;
  instagram: { id: string; nombre: string } | null;
  /** Salió del usuario del sistema: Meta no la deja contestar por Messenger
   *  a los clientes mientras la app no tenga su revisión (doc 28 §60). */
  soloInstagram?: boolean;
};

type PaginaDeMeta = {
  id: string;
  name: string;
  instagram_business_account?: { id: string; username?: string };
};

const comoPagina = (r: PaginaDeMeta, llave: string): PaginaConectable => {
  const ig = r.instagram_business_account;
  return {
    id: r.id,
    nombre: r.name,
    llave,
    instagram: ig
      ? { id: ig.id, nombre: ig.username ? `@${ig.username}` : r.name }
      : null,
  };
};

/** Conectó, pero la llave no deja activar los avisos: se hace en Meta. */
export const FALTAN_LOS_AVISOS =
  'Falta un paso en Meta: en la app, Messenger → Configuración de la API → tu página → «Agregar suscripciones», marca messages y message_echoes. Este aviso se quita solo con el primer mensaje.';

/** Meta contestó que a la llave le falta un permiso. */
const sinPermiso = (e: unknown): boolean =>
  e instanceof ErrorDeMeta && [10, 100, 200].includes(e.codigo ?? 0);

/** La conversación con Meta. La llave va siempre en la cabecera, nunca en
 *  la dirección: las direcciones quedan en los registros. */
@Injectable()
export class MetaClient {
  private readonly logger = new Logger(MetaClient.name);

  private async pedir<T>(
    llave: string,
    ruta: string,
    cuerpo?: unknown,
    topeMs = TOPE_MS,
  ): Promise<T> {
    const archivo = cuerpo instanceof FormData;
    let respuesta: Response;
    try {
      respuesta = await fetch(`${API}${ruta}`, {
        method: cuerpo === undefined ? 'GET' : 'POST',
        headers: {
          Authorization: `Bearer ${llave}`,
          // Con un archivo, el tipo y su separador los pone `fetch`.
          ...(archivo ? {} : { 'Content-Type': 'application/json' }),
        },
        body: cuerpo === undefined || archivo ? cuerpo : JSON.stringify(cuerpo),
        signal: AbortSignal.timeout(topeMs),
      });
    } catch {
      throw new ErrorDeMeta(
        'Meta no contestó. El mensaje puede haber salido igual: revísalo antes de repetirlo.',
      );
    }
    const json = (await respuesta.json().catch(() => ({}))) as {
      error?: {
        code?: number;
        error_subcode?: number;
        message?: string;
        fbtrace_id?: string;
      };
    };
    if (!respuesta.ok || json.error) {
      const e = json.error;
      // El 190 es de la llave, y Meta puede repetirla en su texto.
      this.logger.warn(
        `Meta ${respuesta.status}: código ${e?.code}, detalle ${e?.error_subcode}, rastro ${e?.fbtrace_id}` +
          (e?.code === 190 ? '' : `: ${(e?.message ?? '').slice(0, 200)}`),
      );
      throw new ErrorDeMeta(
        explicarErrorDeMeta(
          json.error?.code,
          json.error?.error_subcode,
          json.error?.message,
        ),
        json.error?.code ?? null,
      );
    }
    return json as T;
  }

  /** Manda un texto y devuelve el id del mensaje. Por Instagram, uno largo
   *  sale en varios: vale el id del primero. */
  async enviar(
    llave: string,
    paginaId: string,
    contacto: string,
    texto: string,
    tipo: TipoDeCanal = 'messenger',
  ): Promise<string> {
    if (tipo !== 'instagram')
      return this.unTexto(llave, paginaId, contacto, texto);
    const [primera, ...resto] = enPartes(texto, MAXIMO_DE_INSTAGRAM);
    const mid = await this.unTexto(llave, paginaId, contacto, primera);
    try {
      for (const parte of resto)
        await this.unTexto(llave, paginaId, contacto, parte);
    } catch (error) {
      if (!(error instanceof ErrorDeMeta)) throw error;
      throw new ErrorDeMeta(
        `Salió solo el comienzo del mensaje: ${error.message}`,
        error.codigo,
      );
    }
    return mid;
  }

  private async unTexto(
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

  /** Por Messenger e Instagram el texto y el archivo son dos mensajes. El archivo se sube
   *  antes de decir nada: si Meta no lo recibe, no sale el texto solo. */
  async enviarConArchivo(
    llave: string,
    paginaId: string,
    contacto: string,
    pdf: Documento,
    texto: string,
    tipo: TipoDeCanal = 'messenger',
  ): Promise<string> {
    const pagina = encodeURIComponent(paginaId);
    const clase = esFoto(pdf) ? 'image' : 'file';
    const cuerpo = new FormData();
    cuerpo.append(
      'message',
      JSON.stringify({
        attachment: { type: clase, payload: { is_reusable: true } },
      }),
    );
    cuerpo.append(
      'filedata',
      new Blob([new Uint8Array(pdf.contenido)], {
        type: mimeDelDocumento(pdf),
      }),
      pdf.nombre,
    );
    const { attachment_id: archivo } = await this.pedir<{
      attachment_id?: string;
    }>(
      llave,
      `/${pagina}/message_attachments${tipo === 'instagram' ? '?platform=instagram' : ''}`,
      cuerpo,
      TOPE_DE_SUBIDA_MS,
    );
    if (!archivo) throw new ErrorDeMeta('Meta no recibió el archivo.');
    // Una foto puede ir sin texto (§87).
    const mid = texto
      ? await this.enviar(llave, paginaId, contacto, texto, tipo)
      : null;
    try {
      const r = await this.pedir<{ message_id?: string }>(
        llave,
        `/${pagina}/messages`,
        {
          recipient: { id: contacto },
          messaging_type: 'RESPONSE',
          message: {
            attachment: { type: clase, payload: { attachment_id: archivo } },
          },
        },
      );
      const suyo = mid ?? r.message_id;
      if (!suyo) throw new ErrorDeMeta('Meta no confirmó el mensaje.');
      return suyo;
    } catch (error) {
      if (!(error instanceof ErrorDeMeta) || !mid) throw error;
      throw new ErrorDeMeta(
        `El texto salió, pero ${clase === 'image' ? 'la foto' : 'el PDF'} no: ${error.message}`,
        error.codigo,
      );
    }
  }

  // ---- WhatsApp (doc 28 §27) ----
  // Nunca `/register`: el número ya está registrado y lo usa otro sistema.

  enviarWhatsapp(
    llave: string,
    numeroId: string,
    contacto: string,
    texto: string,
  ): Promise<string> {
    return this.porWhatsapp(llave, numeroId, contacto, {
      type: 'text',
      text: { body: texto },
    });
  }

  /** Una plantilla aprobada por Meta: lo único que sale pasadas las 24
   *  horas desde que el otro escribió. */
  enviarPlantilla(
    llave: string,
    numeroId: string,
    contacto: string,
    nombre: string,
    datos: string[],
  ): Promise<string> {
    return this.porWhatsapp(llave, numeroId, contacto, {
      type: 'template',
      template: {
        name: nombre,
        language: { code: 'es' },
        components: [
          {
            type: 'body',
            parameters: datos.map((text) => ({ type: 'text', text })),
          },
        ],
      },
    });
  }

  /** Un PDF o una foto con su texto al pie: se sube y se manda por su id. Un
   *  texto que no cabe al pie sale antes, entero. */
  async enviarDocumento(
    llave: string,
    numeroId: string,
    contacto: string,
    pdf: Documento,
    texto: string,
  ): Promise<string> {
    const cuerpo = new FormData();
    cuerpo.append('messaging_product', 'whatsapp');
    cuerpo.append('type', mimeDelDocumento(pdf));
    cuerpo.append(
      'file',
      new Blob([new Uint8Array(pdf.contenido)], {
        type: mimeDelDocumento(pdf),
      }),
      pdf.nombre,
    );
    const { id: archivo } = await this.pedir<{ id?: string }>(
      llave,
      `/${encodeURIComponent(numeroId)}/media`,
      cuerpo,
      TOPE_DE_SUBIDA_MS,
    );
    if (!archivo) throw new ErrorDeMeta('Meta no recibió el archivo.');
    const alPie = texto.length <= TOPE_DEL_PIE;
    const antes = alPie
      ? null
      : await this.enviarWhatsapp(llave, numeroId, contacto, texto);
    const conPie = { id: archivo, ...(alPie && texto && { caption: texto }) };
    try {
      const mid = await this.porWhatsapp(
        llave,
        numeroId,
        contacto,
        esFoto(pdf)
          ? { type: 'image', image: conPie }
          : {
              type: 'document',
              document: { ...conPie, filename: pdf.nombre },
            },
      );
      return antes ?? mid;
    } catch (error) {
      if (!antes || !(error instanceof ErrorDeMeta)) throw error;
      throw new ErrorDeMeta(
        `El texto salió, pero el archivo no: ${error.message}`,
        error.codigo,
      );
    }
  }

  private async porWhatsapp(
    llave: string,
    numeroId: string,
    contacto: string,
    mensaje: object,
  ): Promise<string> {
    const r = await this.pedir<{ messages?: { id?: string }[] }>(
      llave,
      `/${encodeURIComponent(numeroId)}/messages`,
      {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        ...(esTelefono(contacto) ? { to: contacto } : { recipient: contacto }),
        ...mensaje,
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
  ): Promise<{ id: string; nombre: string; soloTelefono: boolean } | null> {
    const r = await this.pedir<{
      data?: {
        id: string;
        platform_type?: string;
        display_phone_number?: string;
        verified_name?: string;
      }[];
    }>(
      llave,
      `/${encodeURIComponent(cuenta)}/phone_numbers?limit=100&fields=id,display_phone_number,verified_name,platform_type`,
    );
    const n = r.data?.find((x) => x.id === numeroId);
    return n
      ? {
          id: n.id,
          soloTelefono: !!n.platform_type && n.platform_type !== 'CLOUD_API',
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
    let r: PaginaDeMeta;
    try {
      r = await this.pedir(
        llave,
        '/me?fields=id,name,instagram_business_account{id,username}',
      );
    } catch (error) {
      if (!sinPermiso(error)) throw error;
      return this.paginaPorSuLlave(llave);
    }
    return comoPagina(r, llave);
  }

  /** La llave que genera la app de Meta solo trae el permiso de mensajes y
   *  no deja leer la página. De quién es, lo dice la propia llave. */
  private async paginaPorSuLlave(llave: string): Promise<PaginaConectable> {
    const { data } = await this.pedir<{
      data?: {
        type?: string;
        is_valid?: boolean;
        profile_id?: string;
        scopes?: string[];
      };
    }>(llave, '/debug_token', { method: 'GET', input_token: llave });
    if (data?.is_valid && ['SYSTEM_USER', 'USER'].includes(data.type ?? ''))
      return {
        ...(await this.paginaDelUsuario(llave)),
        ...(data.type === 'SYSTEM_USER' && { soloInstagram: true }),
      };
    if (
      data?.type !== 'PAGE' ||
      !data.is_valid ||
      !data.profile_id ||
      !data.scopes?.includes('pages_messaging')
    )
      throw new ErrorDeMeta('La llave no es de una página con mensajes.');
    return {
      id: data.profile_id,
      nombre: 'Página de Facebook',
      llave,
      instagram: null,
    };
  }

  /** De la llave de un usuario sale la de su página (doc 28 §55). */
  private async paginaDelUsuario(llave: string): Promise<PaginaConectable> {
    const { data = [] } = await this.pedir<{
      data?: (PaginaDeMeta & { access_token?: string })[];
    }>(
      llave,
      '/me/accounts?fields=id,name,access_token,instagram_business_account{id,username}',
    );
    const [pagina] = data;
    if (data.length !== 1 || !pagina.access_token)
      throw new ErrorDeMeta('La llave tiene que ser de una sola página.');
    return comoPagina(pagina, pagina.access_token);
  }

  /** Instagram avisa por su propia lista en la app. La dirección es la misma
   *  que ya usa la página. Falso si quedó sin activar. */
  async activarAvisosDeInstagram(
    app: string,
    secreto: string,
    palabra: string,
  ): Promise<boolean> {
    if (!app || !palabra) return false;
    const llave = `${app}|${secreto}`;
    const ruta = `/${encodeURIComponent(app)}/subscriptions`;
    try {
      const { data = [] } = await this.pedir<{
        data?: {
          object?: string;
          callback_url?: string;
          active?: boolean;
          fields?: { name?: string }[];
        }[];
      }>(llave, ruta);
      const de = (objeto: string) => data.find((s) => s.object === objeto);
      const ya = de('instagram');
      if (ya?.active && ya.fields?.some((f) => f.name === 'messages'))
        return true;
      const direccion = de('page')?.callback_url;
      if (!direccion) return false;
      await this.pedir(llave, ruta, {
        object: 'instagram',
        callback_url: direccion,
        verify_token: palabra,
        fields: ['messages', 'messaging_seen'],
      });
      return true;
    } catch (error) {
      if (!(error instanceof ErrorDeMeta)) throw error;
      return false;
    }
  }

  /** Le pide a Meta que avise los mensajes de esta página. Falso si la
   *  llave no tiene permiso para pedirlo. */
  async suscribir(llave: string, paginaId: string): Promise<boolean> {
    try {
      await this.pedir(
        llave,
        `/${encodeURIComponent(paginaId)}/subscribed_apps`,
        {
          subscribed_fields: [
            'messages',
            'message_echoes',
            'message_deliveries',
            'message_reads',
          ],
        },
      );
      return true;
    } catch (error) {
      if (!sinPermiso(error)) throw error;
      return false;
    }
  }

  async nombreDe(
    llave: string,
    tipo: TipoDeCanal,
    contacto: string,
  ): Promise<string | null> {
    let nombre: string | undefined;
    if (tipo === 'instagram') {
      const perfil = await this.pedir<{ name?: string }>(
        llave,
        `/${encodeURIComponent(contacto)}?fields=name`,
      ).catch((error: unknown) => {
        // Se niega mientras no nos escriba: queda su usuario (doc 28 §64).
        if (error instanceof ErrorDeMeta) return null;
        throw error;
      });
      // Hay quien se llama «.»: ahí dice más su usuario.
      if (/[\p{L}\p{N}]/u.test(perfil?.name ?? '')) nombre = perfil?.name;
    }
    if (!nombre) {
      // El perfil de Messenger pide un permiso con revisión de Meta. La
      // conversación trae el nombre con la llave de la página (doc 28 §39).
      const r = await this.pedir<{
        data?: {
          participants?: {
            data?: { id?: string; name?: string; username?: string }[];
          };
        }[];
      }>(
        llave,
        `/me/conversations?platform=${tipo}&user_id=${encodeURIComponent(contacto)}&fields=participants`,
      );
      const p = r.data
        ?.flatMap((c) => c.participants?.data ?? [])
        .find((x) => x.id === contacto);
      nombre = p?.name || (p?.username ? `@${p.username}` : undefined);
    }
    return nombre?.trim().slice(0, 120) || null;
  }

  /** Los últimos mensajes con esa persona, como los tiene la página: también
   *  los que Meta contestó sola, que no llegan por aviso (doc 28 §40). */
  async mensajesDe(
    llave: string,
    contacto: string,
    tipo: TipoDeCanal = 'messenger',
  ): Promise<DeLaPagina[]> {
    const r = await this.pedir<{
      data?: {
        messages?: {
          data?: {
            id: string;
            message?: string;
            from?: { id?: string };
            created_time: string;
          }[];
        };
      }[];
    }>(
      llave,
      `/me/conversations?platform=${tipo}&user_id=${encodeURIComponent(contacto)}` +
        '&fields=messages.limit(25){id,message,from,created_time}',
    );
    return (r.data ?? [])
      .flatMap((c) => c.messages?.data ?? [])
      .map((m) => ({
        id: m.id,
        texto: m.message ?? '',
        delCliente: m.from?.id === contacto,
        // Viene como «+0000», sin los dos puntos.
        enviadoEn: new Date(
          m.created_time.replace(/([+-]\d{2})(\d{2})$/, '$1:$2'),
        ).toISOString(),
      }));
  }
}
