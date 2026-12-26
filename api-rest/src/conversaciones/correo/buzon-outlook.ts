import { firmaDe } from 'src/quotations/envio-belia/buzones';
import {
  APLICACION_POR_DEFECTO,
  INQUILINO_POR_DEFECTO,
  OutlookDeLaCasa,
} from 'src/quotations/seguimiento/outlook';
import { mimeDelDocumento } from '../documento';
import { esDeTema } from './carpeta';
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

type DeCarpeta = {
  id: string;
  parentFolderId?: string;
  flag?: { flagStatus?: string };
  categories?: string[];
  singleValueExtendedProperties?: { value: string }[];
};
/** Outlook marca lo fijado con una fecha del año 4500. */
const FIJADO = 'SystemTime 0x0F02';
/** Lo que el equipo marcó a mano no se mueve. */
const protegido = (m: DeCarpeta): boolean =>
  m.flag?.flagStatus === 'flagged' ||
  !!m.categories?.length ||
  !!m.singleValueExtendedProperties?.some(
    (p) => Number(p.value.slice(0, 4)) >= 3000,
  );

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

  async responder({
    sobre,
    para,
    copia,
    html,
    pdf,
  }: Respuesta): Promise<string> {
    const borrador = await this.borradorParaEnviar({
      buzon: this.direccion,
      idMensaje: sobre.id,
      html,
      para,
      cc: copia,
      asunto: sobre.asunto,
      firma: firmaDe(this.direccion),
    });
    if (pdf)
      await this.adjuntar(this.direccion, borrador.id, {
        name: pdf.nombre,
        contentType: mimeDelDocumento(pdf),
        contentBytes: pdf.contenido.toString('base64'),
      });
    await this.enviar(this.direccion, borrador.id);
    return borrador.id;
  }

  /** Las carpetas de la bandeja, con las de adentro como «Clientes/CCU». */
  private async carpetas(b: string): Promise<Map<string, string>> {
    type Carpeta = {
      id: string;
      displayName: string;
      childFolderCount?: number;
    };
    const de = async (id: string, antes = ''): Promise<[string, string][]> => {
      const { value = [] } = await this.llamar<{ value?: Carpeta[] }>(
        'GET',
        `/users/${b}/mailFolders/${encodeURIComponent(id)}/childFolders?$top=200&$select=id,displayName,childFolderCount`,
      );
      const adentro = await Promise.all(
        value
          .filter((c) => !antes && c.childFolderCount)
          .map((c) => de(c.id, `${c.displayName}/`)),
      );
      return [
        ...value.map((c): [string, string] => [antes + c.displayName, c.id]),
        ...adentro.flat(),
      ];
    };
    return new Map(await de('inbox'));
  }

  async guardar(
    hilo: string,
    persona: string,
    carpeta: string | null,
  ): Promise<string | null> {
    const b = this.buzon(this.direccion);
    const texto = (t: string) => `'${t.replace(/'/g, "''")}'`;
    const mensajes = (filtro: string, campos: string) =>
      this.llamar<{ value?: DeCarpeta[] }>(
        'GET',
        `/users/${b}/messages?$filter=${encodeURIComponent(filtro)}&$top=100&$select=${campos}`,
      ).then((r) => r.value ?? []);
    const [bandeja, delHilo, suyos, hay] = await Promise.all([
      this.llamar<{ id: string }>(
        'GET',
        `/users/${b}/mailFolders/inbox?$select=id`,
      ),
      mensajes(
        `conversationId eq ${texto(hilo)}`,
        `id,parentFolderId,flag,categories&$expand=${encodeURIComponent(`singleValueExtendedProperties($filter=id eq '${FIJADO}')`)}`,
      ),
      mensajes(
        `from/emailAddress/address eq ${texto(persona)}`,
        'id,parentFolderId',
      ),
      this.carpetas(b),
    ]);
    const quedan = delHilo.filter((m) => m.parentFolderId === bandeja.id);
    // Donde ya se guardaron los de esa persona; si es nueva, por el tema.
    const nombre = new Map([...hay].map(([n, id]) => [id, n]));
    if (!quedan.length)
      return (
        delHilo.map((m) => nombre.get(m.parentFolderId ?? '')).find(Boolean) ??
        null
      );
    if (delHilo.some(protegido)) return null;
    const veces = new Map<string, number>();
    for (const m of suyos) {
      const n = nombre.get(m.parentFolderId ?? '');
      if (n && esDeTema(this.direccion, n))
        veces.set(n, (veces.get(n) ?? 0) + 1);
    }
    const donde =
      [...veces].sort((x, y) => y[1] - x[1])[0]?.[0] ?? carpeta ?? '';
    const destino = hay.get(donde);
    if (!destino) return null;
    if (this.escribe)
      for (const m of quedan)
        await this.llamar(
          'POST',
          `/users/${b}/messages/${encodeURIComponent(m.id)}/move`,
          { destinationId: destino },
        );
    return donde;
  }
}
