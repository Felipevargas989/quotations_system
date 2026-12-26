import { Logger } from '@nestjs/common';
import type {
  Canal,
  Conversacion,
  ConversacionesRepository,
  Mensaje,
} from './conversaciones.repository';
import { MAXIMO_DE_INSTAGRAM } from './meta/en-partes';
import { resumenDe, type MensajeQueLlega } from './meta/entrada';
import type { MetaClient } from './meta/meta.client';
import type { SalidaDelChat } from './salida.service';

const DE_LA_PAGINA = new Set<string>(['messenger', 'instagram']);

// LO QUE META CONTESTA SOLA (doc 28 §40, 24-12-2026): el saludo y las
// respuestas a los botones de un anuncio. Meta no avisa que las mandó, así que
// se leen de la conversación de la página.

/** Cómo quedan firmadas. */
export const AUTOMATICA = 'Respuesta automática de Meta';
export const esAutomatica = (
  m: Pick<Mensaje, 'autor' | 'autor_nombre'>,
): boolean => m.autor === 'afuera' && m.autor_nombre === AUTOMATICA;

/** Medido en 25 chats: el saludo sale hasta 3 segundos antes del mensaje del
 *  cliente y la respuesta hasta 5 después. Una persona no alcanza. */
const ANTES_MS = 5_000;
const DESPUES_MS = 9_000;
/** Cuánto se espera a que Meta conteste. */
const ESPERA_MS = 8_000;
/** Meta anota así el clic en el anuncio: no es algo que se le dijo. */
const CLIC_EN_EL_ANUNCIO = /respondió (a )?un anuncio\.?$/;
/** Avisos de Meta al dueño de la página: «Tu agente de IA responderá.», «Tu
 *  agente de IA te ha transferido este chat.». Tampoco responden nada (§70). */
const DEL_AGENTE =
  /^Tu agente de IA (responderá|te ha transferido este chat)\.?$/;
const noDiceNada = (texto: string) =>
  CLIC_EN_EL_ANUNCIO.test(texto) || DEL_AGENTE.test(texto);

export type DeLaPagina = {
  id: string;
  texto: string;
  delCliente: boolean;
  enviadoEn: string;
};

/** Las que respondió Meta y Eventia todavía no tiene. */
export function automaticas(
  mensajes: DeLaPagina[],
  guardados: { id_externo: string | null; texto: string | null }[],
): DeLaPagina[] {
  const hora = (m: DeLaPagina) => new Date(m.enviadoEn).getTime();
  const delCliente = mensajes.filter((m) => m.delCliente).map(hora);
  return mensajes.filter((m) => {
    const texto = m.texto.trim();
    if (m.delCliente || !texto || noDiceNada(texto)) return false;
    // Por el texto se reconoce una nuestra que recién va saliendo.
    // Una larga de Instagram salió en partes: cada una es un pedazo.
    if (
      guardados.some((g) => g.id_externo === m.id || g.texto?.includes(texto))
    )
      return false;
    return delCliente.some(
      (c) => hora(m) - c >= -ANTES_MS && hora(m) - c <= DESPUES_MS,
    );
  });
}

// INSTAGRAM SÍ LAS AVISA (§69, 25-12-2026), igual que lo que escribe alguien
// en la app. También avisa lo que mandó Eventia, a veces con otro id.

/** Hasta dónde se mira atrás para saber de quién es. */
const ATRAS_MS = 10 * 60_000;
/** Cuánto puede tardar el aviso de algo nuestro: un PDF se sube primero. */
const ECO_MS = 2 * 60_000;
/** El mensaje del cliente puede venir guardándose. Meta espera 5 segundos. */
const OTRA_MIRADA_MS = 1_500;

type QueSale = Pick<MensajeQueLlega, 'texto' | 'adjuntos' | 'enviadoEn'>;
type Reciente = Pick<
  Mensaje,
  'sentido' | 'autor' | 'autor_nombre' | 'texto' | 'adjuntos' | 'enviado_en'
>;

/** De quién es algo que salió por Instagram. */
export function deQuienEs(
  m: QueSale,
  recientes: Reciente[],
): 'eventia' | 'meta' | 'equipo' | 'nadie' {
  if (m.texto && noDiceNada(m.texto.trim())) return 'nadie';
  const hora = Date.parse(m.enviadoEn);
  const deEventia = (r: Reciente) => {
    if (r.sentido !== 'sale' || r.autor === 'afuera') return false;
    if (Math.abs(hora - Date.parse(r.enviado_en)) > ECO_MS) return false;
    if (!m.texto)
      return (
        // Un PDF o una foto nuestra (§87).
        ['file', 'image'].some((t) =>
          [m, r].every((x) => x.adjuntos?.some((a) => a.tipo === t)),
        )
      );
    const nuestro = r.texto ?? '';
    return (
      nuestro.trim() === m.texto.trim() ||
      // Una larga sale en partes, y cada una avisa por su cuenta.
      (Buffer.byteLength(nuestro) > MAXIMO_DE_INSTAGRAM &&
        nuestro.includes(m.texto.trim()))
    );
  };
  if (recientes.some(deEventia)) return 'eventia';

  // Las de un anuncio son un texto o una tarjeta; una foto la manda alguien.
  const puedeSer = m.texto
    ? !m.adjuntos.length
    : m.adjuntos.length > 0 && m.adjuntos.every((a) => a.tipo === 'template');
  const hayAlguien = recientes.some(
    (r) =>
      r.sentido === 'sale' &&
      (r.autor === 'persona' || (r.autor === 'afuera' && !esAutomatica(r))),
  );
  const alTiro = recientes.some((r) => {
    const pasaron = hora - Date.parse(r.enviado_en);
    return (
      r.sentido === 'entra' && pasaron >= -ANTES_MS && pasaron <= DESPUES_MS
    );
  });
  return puedeSer && !hayAlguien && alTiro ? 'meta' : 'equipo';
}

export class RespuestasAutomaticas {
  private readonly logger = new Logger(RespuestasAutomaticas.name);
  /** Hasta qué mensaje del cliente se buscó, por chat. */
  private readonly buscadas = new Map<number, string | null>();

  constructor(
    private readonly repo: ConversacionesRepository,
    private readonly meta: MetaClient,
    private readonly salida: SalidaDelChat,
  ) {}

  /** Lo que salió por Instagram y no lo escribió nadie. Verdadero si ya quedó
   *  resuelto: el chat no pasa a ser del equipo. */
  async esDeNadie(canal: Canal, m: MensajeQueLlega): Promise<boolean> {
    if (canal.tipo !== 'instagram' || m.sentido !== 'sale') return false;
    const mirar = async () => {
      const desde = new Date(Date.parse(m.enviadoEn) - ATRAS_MS).toISOString();
      const chat = await this.repo.recientesDe(canal, m.contacto, desde);
      return { id: chat?.id, es: deQuienEs(m, chat?.mensajes ?? []) };
    };
    let { id, es } = await mirar();
    if (es === 'equipo') {
      await new Promise((listo) => setTimeout(listo, OTRA_MIRADA_MS));
      ({ id, es } = await mirar());
    }
    if (es === 'equipo' || !id) return false;
    if (es === 'meta')
      await this.repo.anotarAutomatica(canal.company_id, id, {
        id_externo: m.id,
        texto: m.texto,
        adjuntos: m.adjuntos,
        autor_nombre: AUTOMATICA,
        enviado_en: m.enviadoEn,
        resumen: resumenDe(m.texto, m.adjuntos),
      });
    return true;
  }

  alLlegar(canal: Canal, id: number, contacto: string): void {
    if (!DE_LA_PAGINA.has(canal.tipo)) return;
    setTimeout(() => void this.buscar(canal, id, contacto), ESPERA_MS).unref();
  }

  /** Las de un chat que llegó antes, o si el motor se reinició. */
  async alAbrir(canal: Canal, c: Conversacion): Promise<void> {
    if (!DE_LA_PAGINA.has(canal.tipo) || !canal.activo) return;
    if (this.buscadas.get(c.id) === c.ultimo_del_cliente_en) return;
    this.buscadas.set(c.id, c.ultimo_del_cliente_en);
    await this.buscar(canal, c.id, c.contacto_id_externo);
  }

  /** Nunca lanza. */
  async buscar(canal: Canal, id: number, contacto: string): Promise<void> {
    const empresa = canal.company_id;
    try {
      const mensajes = await this.meta.mensajesDe(
        this.salida.llaveDe(canal),
        contacto,
        canal.tipo,
      );
      const guardados = await this.repo.loQueSalio(id, empresa);
      for (const m of automaticas(mensajes, guardados))
        await this.repo.anotarAutomatica(empresa, id, {
          id_externo: m.id,
          texto: m.texto,
          autor_nombre: AUTOMATICA,
          enviado_en: m.enviadoEn,
          resumen: resumenDe(m.texto, []),
        });
    } catch (error) {
      this.logger.warn(
        `sin las respuestas automáticas del chat ${id}: ${(error as Error).message}`,
      );
    }
  }
}
