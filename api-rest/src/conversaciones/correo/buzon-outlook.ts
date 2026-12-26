import { firmaDe } from 'src/quotations/envio-belia/buzones';
import {
  APLICACION_POR_DEFECTO,
  INQUILINO_POR_DEFECTO,
  OutlookDeLaCasa,
} from 'src/quotations/seguimiento/outlook';
import {
  porFecha,
  type Buzon,
  type CorreoLeido,
  type Respuesta,
} from './correo-leido';
import { traeClientes } from './filtro';
import { soloLoNuevo, textoDelHtml } from './limpiar';

type Persona = { emailAddress?: { address?: string; name?: string } };
export type DeGraph = {
  id: string;
  conversationId?: string;
  subject?: string;
  from?: Persona;
  replyTo?: Persona[];
  toRecipients?: Persona[];
  ccRecipients?: Persona[];
  receivedDateTime?: string;
  sentDateTime?: string;
  isDraft?: boolean;
  internetMessageHeaders?: { name: string; value: string }[];
  uniqueBody?: { contentType?: string; content?: string };
  body?: { contentType?: string; content?: string };
  attachments?: {
    id: string;
    name?: string;
    contentType?: string;
    isInline?: boolean;
    '@odata.type'?: string;
  }[];
};

const CAMPOS =
  'id,conversationId,subject,from,replyTo,toRecipients,ccRecipients,receivedDateTime,sentDateTime,isDraft,internetMessageHeaders,uniqueBody';
const ARCHIVOS = '&$expand=attachments($select=id,name,contentType,isInline)';
/** De a cuántos se piden, y cuántas páginas como mucho en una pasada. */
const POR_PAGINA = 50;
const PAGINAS = 10;

const correo = (p?: Persona) =>
  (p?.emailAddress?.address ?? '').trim().toLowerCase();

/** Un buzón de la empresa en Outlook, para Conversaciones. */
export class BuzonDeOutlook extends OutlookDeLaCasa implements Buzon {
  constructor(
    readonly direccion: string,
    /** Falso: solo lee, y cualquier cambio se rechaza aquí mismo. */
    private readonly escribe: boolean,
    pedir?: typeof fetch,
  ) {
    super({
      secreto: process.env.MS_CLIENT_SECRET?.trim() ?? '',
      inquilino: process.env.MS_TENANT_ID?.trim() || INQUILINO_POR_DEFECTO,
      aplicacion: process.env.MS_CLIENT_ID?.trim() || APLICACION_POR_DEFECTO,
      buzones: [direccion],
      empresa: 'Valle del Sol',
      fetch: pedir,
    });
  }

  protected llamar<T>(
    metodo: 'GET' | 'POST' | 'PATCH' | 'DELETE',
    ruta: string,
    cuerpo?: unknown,
    // Aquí siempre: el mismo id aunque el correo cambie de carpeta.
    inmutable = true,
  ): Promise<T> {
    if (metodo !== 'GET' && !this.escribe)
      return Promise.reject(
        new Error('En el laboratorio el buzón solo se lee.'),
      );
    return super.llamar<T>(metodo, ruta, cuerpo, inmutable);
  }

  private aCorreo(m: DeGraph): CorreoLeido {
    const de = correo(m.from);
    const u = m.uniqueBody;
    const contenido = u?.content ?? '';
    return {
      id: m.id,
      hilo: m.conversationId ?? m.id,
      de,
      nombre: m.from?.emailAddress?.name?.trim() || null,
      responderA: correo(m.replyTo?.[0]) || null,
      para: (m.toRecipients ?? []).map(correo).filter(Boolean),
      copia: (m.ccRecipients ?? []).map(correo).filter(Boolean),
      asunto: m.subject ?? '',
      texto:
        u?.contentType?.toLowerCase() === 'html'
          ? textoDelHtml(contenido)
          : soloLoNuevo(contenido),
      cabeceras: Object.fromEntries(
        (m.internetMessageHeaders ?? []).map((h) => [
          h.name.toLowerCase(),
          h.value,
        ]),
      ),
      archivos: (m.attachments ?? [])
        .filter(
          (a) =>
            !a.isInline &&
            (a['@odata.type'] ?? '#microsoft.graph.fileAttachment') ===
              '#microsoft.graph.fileAttachment',
        )
        .map((a) => ({
          id: a.id,
          nombre: a.name ?? 'Archivo',
          mime: a.contentType ?? '',
        })),
      fecha: m.sentDateTime ?? m.receivedDateTime ?? '',
      sentido: this.esDeLaCasa(de) && !traeClientes(de) ? 'sale' : 'entra',
    };
  }

  private async todos(ruta: string): Promise<CorreoLeido[]> {
    const lista: DeGraph[] = [];
    let sigue: string | undefined = ruta;
    for (let i = 0; sigue && i < PAGINAS; i++) {
      const r: { value?: DeGraph[]; '@odata.nextLink'?: string } =
        await this.llamar('GET', sigue);
      lista.push(...(r.value ?? []));
      sigue = r['@odata.nextLink']?.replace(
        'https://graph.microsoft.com/v1.0',
        '',
      );
    }
    return lista
      .filter((m) => !m.isDraft && correo(m.from))
      .map((m) => this.aCorreo(m))
      .sort(porFecha);
  }

  async nuevos(desde: Date): Promise<CorreoLeido[]> {
    const b = this.buzon(this.direccion);
    const filtro = encodeURIComponent(
      `receivedDateTime ge ${desde.toISOString().replace(/\.\d+Z$/, 'Z')}`,
    );
    const de = (carpeta: string) =>
      this.todos(
        `/users/${b}/mailFolders/${carpeta}/messages?$filter=${filtro}` +
          `&$orderby=receivedDateTime%20asc&$top=${String(POR_PAGINA)}&$select=${CAMPOS}${ARCHIVOS}`,
      );
    return (await Promise.all([de('inbox'), de('sentitems')]))
      .flat()
      .sort(porFecha);
  }

  hilo(id: string): Promise<CorreoLeido[]> {
    const filtro = encodeURIComponent(
      `conversationId eq '${id.replace(/'/g, "''")}'`,
    );
    return this.todos(
      `/users/${this.buzon(this.direccion)}/messages?$filter=${filtro}` +
        `&$top=${String(POR_PAGINA)}&$select=${CAMPOS}${ARCHIVOS}`,
    );
  }

  async completo(id: string): Promise<string> {
    const m = await this.llamar<DeGraph>(
      'GET',
      `/users/${this.buzon(this.direccion)}/messages/${encodeURIComponent(id)}?$select=body`,
    );
    const contenido = m.body?.content ?? '';
    return m.body?.contentType?.toLowerCase() === 'html'
      ? contenido
      : `<pre style="white-space:pre-wrap;font-family:inherit">${contenido.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</pre>`;
  }

  async archivo(id: string, cual: string): Promise<Buffer> {
    const a = await this.llamar<{ contentBytes?: string }>(
      'GET',
      `/users/${this.buzon(this.direccion)}/messages/${encodeURIComponent(id)}/attachments/${encodeURIComponent(cual)}`,
    );
    return Buffer.from(a.contentBytes ?? '', 'base64');
  }

  async responder({ sobre, para, html, pdf }: Respuesta): Promise<string> {
    const borrador = await this.borradorParaEnviar({
      buzon: this.direccion,
      idMensaje: sobre.id,
      html,
      para,
      cc: [],
      asunto: sobre.asunto,
      firma: firmaDe(this.direccion),
    });
    if (pdf)
      await this.adjuntar(this.direccion, borrador.id, {
        name: pdf.nombre,
        contentType: 'application/pdf',
        contentBytes: pdf.contenido.toString('base64'),
      });
    await this.enviar(this.direccion, borrador.id);
    return borrador.id;
  }
}
