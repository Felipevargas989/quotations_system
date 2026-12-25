import { Logger } from '@nestjs/common';
import type {
  Canal,
  Conversacion,
  ConversacionesRepository,
  Mensaje,
} from './conversaciones.repository';
import { resumenDe } from './meta/entrada';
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
    if (m.delCliente || !texto || CLIC_EN_EL_ANUNCIO.test(texto)) return false;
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

export class RespuestasAutomaticas {
  private readonly logger = new Logger(RespuestasAutomaticas.name);
  /** Hasta qué mensaje del cliente se buscó, por chat. */
  private readonly buscadas = new Map<number, string | null>();

  constructor(
    private readonly repo: ConversacionesRepository,
    private readonly meta: MetaClient,
    private readonly salida: SalidaDelChat,
  ) {}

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
