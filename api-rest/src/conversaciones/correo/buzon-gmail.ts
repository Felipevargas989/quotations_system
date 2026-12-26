import { FIRMA_DEL_COMPLEJO } from 'src/quotations/envio-belia/firma-del-complejo';
import { formatear } from 'src/quotations/seguimiento/outlook';
import {
  porFecha,
  type ArchivoDelCorreo,
  type Buzon,
  type CorreoLeido,
  type Respuesta,
} from './correo-leido';
import { soloLoNuevo, textoDelHtml } from './limpiar';
import { armarMime } from './mime';

const API = 'https://gmail.googleapis.com/gmail/v1/users/me';
const PERMISO = 'https://oauth2.googleapis.com/token';
const A_LA_VEZ = 5;
const POR_PASADA = 200;

export type ParteDeGmail = {
  partId?: string;
  mimeType?: string;
  filename?: string;
  headers?: { name: string; value: string }[];
  body?: { data?: string; attachmentId?: string };
  parts?: ParteDeGmail[];
};
export type DeGmail = {
  id: string;
  threadId: string;
  internalDate?: string;
  labelIds?: string[];
  payload?: ParteDeGmail;
};

const partes = (p?: ParteDeGmail): ParteDeGmail[] =>
  p ? [p, ...(p.parts ?? []).flatMap(partes)] : [];

const leer = (p?: ParteDeGmail): string =>
  Buffer.from(p?.body?.data ?? '', 'base64url').toString('utf8');

const elDe = (m: DeGmail, mime: string) =>
  partes(m.payload).find(
    (p) => p.mimeType === mime && p.body?.data && !p.filename,
  );

/** «Ana Pérez <ana@x.cl>» → su nombre y su correo. */
export const persona = (
  valor?: string,
): { correo: string; nombre: string | null } => {
  const v = (valor ?? '').trim();
  const m = /^(.*?)<([^<>]+)>\s*$/.exec(v);
  const nombre = m?.[1].trim().replace(/^"|"$/g, '').trim();
  return {
    correo: (m?.[2] ?? v).trim().toLowerCase(),
    nombre: nombre || null,
  };
};

const direcciones = (lista?: string): string[] =>
  (lista ?? '')
    .split(',')
    .map((x) => persona(x).correo)
    .filter(Boolean);

export const aCorreo = (m: DeGmail, direccion: string): CorreoLeido => {
  const cabeceras = Object.fromEntries(
    (m.payload?.headers ?? []).map((h) => [h.name.toLowerCase(), h.value]),
  );
  const de = persona(cabeceras.from);
  const html = elDe(m, 'text/html');
  const plano = elDe(m, 'text/plain');
  return {
    id: m.id,
    hilo: m.threadId,
    de: de.correo,
    nombre: de.nombre,
    responderA: persona(cabeceras['reply-to']).correo || null,
    para: direcciones(cabeceras.to),
    copia: direcciones(cabeceras.cc),
    asunto: cabeceras.subject ?? '',
    // Primero el html, que es lo que ve la persona: hay programas que en el
    // texto plano ponen solo «este correo se lee en html».
    texto: textoDelHtml(leer(html)) || soloLoNuevo(leer(plano)),
    cabeceras,
    archivos: partes(m.payload)
      .filter((p) => {
        const h = (n: string) =>
          p.headers?.find((x) => x.name.toLowerCase() === n)?.value ?? '';
        return (
          p.filename &&
          p.partId &&
          !(h('content-id') && !/^attachment/i.test(h('content-disposition')))
        );
      })
      // Por el número de la parte: el id del archivo cambia en cada lectura.
      .map(
        (p): ArchivoDelCorreo => ({
          id: p.partId ?? '',
          nombre: p.filename ?? 'Archivo',
          mime: p.mimeType ?? '',
        }),
      ),
    fecha: new Date(Number(m.internalDate ?? 0)).toISOString(),
    sentido: de.correo === direccion ? 'sale' : 'entra',
  };
};

/** El Gmail del complejo, para Conversaciones. */
export class BuzonDeGmail implements Buzon {
  private permiso: { valor: string; vence: number } | null = null;

  constructor(
    readonly direccion: string,
    private readonly llave: { id: string; secreto: string; refresco: string },
    private readonly escribe: boolean,
    private readonly pedir: typeof fetch = fetch,
  ) {}

  private async token(): Promise<string> {
    if (this.permiso && this.permiso.vence > Date.now())
      return this.permiso.valor;
    const r = await this.pedir(PERMISO, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: this.llave.id,
        client_secret: this.llave.secreto,
        refresh_token: this.llave.refresco,
        grant_type: 'refresh_token',
      }).toString(),
    });
    if (!r.ok)
      throw new Error(`Google no entregó el permiso (${String(r.status)}).`);
    const d = (await r.json()) as { access_token: string; expires_in?: number };
    this.permiso = {
      valor: d.access_token,
      vence: Date.now() + Math.max(60, (d.expires_in ?? 3600) - 120) * 1000,
    };
    return d.access_token;
  }

  private async llamar<T>(ruta: string, cuerpo?: unknown): Promise<T> {
    if (cuerpo !== undefined && !this.escribe)
      throw new Error('En el laboratorio el buzón solo se lee.');
    const r = await this.pedir(API + ruta, {
      method: cuerpo === undefined ? 'GET' : 'POST',
      headers: {
        Authorization: `Bearer ${await this.token()}`,
        ...(cuerpo === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
    });
    if (!r.ok)
      throw new Error(
        `Gmail respondió ${String(r.status)} en ${ruta.split('?')[0]}`,
      );
    return (await r.json()) as T;
  }

  private uno(id: string): Promise<DeGmail> {
    return this.llamar(`/messages/${encodeURIComponent(id)}?format=full`);
  }

  async nuevos(desde: Date): Promise<CorreoLeido[]> {
    const q = encodeURIComponent(
      `after:${String(Math.floor(desde.getTime() / 1000))} {in:inbox in:sent} -in:drafts`,
    );
    const { messages = [] } = await this.llamar<{
      messages?: { id: string }[];
    }>(`/messages?q=${q}&maxResults=${String(POR_PASADA)}`);
    const lista: DeGmail[] = [];
    for (let i = 0; i < messages.length; i += A_LA_VEZ)
      lista.push(
        ...(await Promise.all(
          messages.slice(i, i + A_LA_VEZ).map((m) => this.uno(m.id)),
        )),
      );
    return lista.map((m) => aCorreo(m, this.direccion)).sort(porFecha);
  }

  async hilo(id: string): Promise<CorreoLeido[]> {
    const { messages = [] } = await this.llamar<{ messages?: DeGmail[] }>(
      `/threads/${encodeURIComponent(id)}?format=full`,
    );
    return messages
      .filter((m) => !m.labelIds?.some((e) => e === 'DRAFT' || e === 'TRASH'))
      .map((m) => aCorreo(m, this.direccion))
      .sort(porFecha);
  }

  async completo(id: string): Promise<string> {
    const m = await this.uno(id);
    const html = elDe(m, 'text/html');
    if (html) return leer(html);
    return `<pre style="white-space:pre-wrap;font-family:inherit">${leer(elDe(m, 'text/plain')).replace(/&/g, '&amp;').replace(/</g, '&lt;')}</pre>`;
  }

  async archivo(id: string, cual: string): Promise<Buffer> {
    const p = partes((await this.uno(id)).payload).find(
      (x) => x.partId === cual,
    );
    if (p?.body?.data) return Buffer.from(p.body.data, 'base64url');
    if (!p?.body?.attachmentId) throw new Error('Ese archivo ya no está.');
    const a = await this.llamar<{ data?: string }>(
      `/messages/${encodeURIComponent(id)}/attachments/${encodeURIComponent(p.body.attachmentId)}`,
    );
    return Buffer.from(a.data ?? '', 'base64url');
  }

  async responder({
    sobre,
    para,
    copia,
    html,
    pdf,
  }: Respuesta): Promise<string> {
    const enviado = await this.llamar<{ id: string }>('/messages/send', {
      threadId: sobre.hilo,
      raw: armarMime({
        de: `Valle del Sol Quillón <${this.direccion}>`,
        para,
        copia,
        asunto: /^re\s*:/i.test(sobre.asunto)
          ? sobre.asunto
          : `Re: ${sobre.asunto}`,
        enRespuestaA: sobre.cabeceras['message-id'],
        referencias: sobre.cabeceras.references,
        html: formatear(html) + FIRMA_DEL_COMPLEJO.html,
        imagenes: FIRMA_DEL_COMPLEJO.imagenes,
        pdf,
      }).toString('base64url'),
    });
    return enviado.id;
  }

  async guardar(
    hilo: string,
    _persona: string,
    carpeta: string | null,
  ): Promise<string | null> {
    const ruta = `/threads/${encodeURIComponent(hilo)}`;
    const [{ messages = [] }, { labels = [] }] = await Promise.all([
      this.llamar<{ messages?: DeGmail[] }>(`${ruta}?format=minimal`),
      this.llamar<{ labels?: { id: string; name: string; type?: string }[] }>(
        '/labels',
      ),
    ]);
    const tiene = (e: string) => messages.some((m) => m.labelIds?.includes(e));
    if (!tiene('INBOX'))
      return labels.find((l) => l.type === 'user' && tiene(l.id))?.name ?? null;
    const donde = labels.find((l) => l.name === carpeta);
    if (!carpeta || !donde || tiene('STARRED')) return null;
    if (this.escribe)
      await this.llamar(`${ruta}/modify`, {
        addLabelIds: [donde.id],
        removeLabelIds: ['INBOX'],
      });
    return carpeta;
  }
}
