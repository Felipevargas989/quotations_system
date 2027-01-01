import type { PinoLogger } from 'nestjs-pino';
import type { AvisosService } from './avisos/avisos.service';
import type {
  Canal,
  ConversacionesRepository,
  Mensaje,
} from './conversaciones.repository';
import type { MensajeQueLlega } from './meta/entrada';
import type { SalidaDeWhatsapp } from './meta/whatsapp';
import { deQuienEs } from './respuestas-automaticas';

// LO QUE SE CONTESTA EN LA BANDEJA DE META POR WHATSAPP (doc 28 §102,
// 1-1-2027). Meta avisa que salió un mensaje y a quién, pero no pasa el texto.
// Queda una marca en el chat: así se ve que alguien contestó y Bela se calla.

export const DESDE_META =
  'Se contestó desde la bandeja de Meta. Meta no nos pasa el texto: hay que leerlo allá.';

/** Lo que tarda en guardarse lo de Eventia y en llegar lo del teléfono. Antes
 *  que el segundo intento del «entregado», para que la marca lo reciba. */
const ESPERA_MS = 3_000;
const ATRAS_MS = 10 * 60_000;
const NUESTRO_MS = 2 * 60_000;

/** Algo de Eventia que salió y no tiene ese id anotado: se cortó a medio
 *  camino, o es el texto que va antes de un archivo. */
const puedeSerNuestro = (m: Mensaje, hora: number): boolean =>
  m.sentido === 'sale' &&
  m.autor !== 'afuera' &&
  Math.abs(hora - Date.parse(m.enviado_en)) < NUESTRO_MS &&
  (m.estado !== 'enviado' || (!!m.texto && m.adjuntos.length > 0));

export class ContestadoDesdeMeta {
  constructor(
    private readonly repo: ConversacionesRepository,
    private readonly avisos: Pick<AvisosService, 'esElEquipo'>,
    private readonly logger: Pick<PinoLogger, 'warn'>,
    private readonly espera = ESPERA_MS,
  ) {}

  private recientes(canal: Canal, contacto: string, enviadoEn: string) {
    const desde = new Date(Date.parse(enviadoEn) - ATRAS_MS).toISOString();
    return this.repo.recientesDe(canal, contacto, desde);
  }

  /** Nunca lanza: un aviso con mensajes no se repite por esto. */
  async marcar(salidas: SalidaDeWhatsapp[]): Promise<void> {
    if (!salidas.length) return;
    await new Promise((listo) => setTimeout(listo, this.espera));
    for (const s of salidas)
      try {
        await this.marcarUna(s);
      } catch (error) {
        this.logger.warn(`salida sin marcar: ${(error as Error).message}`);
      }
  }

  private async marcarUna(s: SalidaDeWhatsapp): Promise<void> {
    const canal = await this.repo.canalDe('whatsapp', s.cuenta);
    if (!canal?.activo) return;
    const chat = await this.recientes(canal, s.contacto, s.enviadoEn);
    if (!chat) return;
    const salio = await this.repo.loQueSalio(chat.id, canal.company_id);
    if (salio.some((m) => m.id_externo === s.id)) return;
    const hora = Date.parse(s.enviadoEn);
    if (chat.mensajes.some((m) => puedeSerNuestro(m, hora))) return;
    const m: MensajeQueLlega = {
      canal: 'whatsapp',
      cuenta: s.cuenta,
      contacto: s.contacto,
      nombre: null,
      id: s.id,
      sentido: 'sale',
      texto: DESDE_META,
      adjuntos: [],
      enviadoEn: s.enviadoEn,
      borrado: false,
      app: null,
    };
    // Un saludo automático sale al tiro: no es alguien que contestó.
    if (deQuienEs(m, chat.mensajes) !== 'equipo') return;
    if (await this.avisos.esElEquipo(canal, m)) return;
    const r = await this.repo.recibir(canal, m);
    if (r.nuevo)
      await this.repo.cambiar(r.conversacion_id, canal.company_id, {
        espera_equipo_en: null,
      });
  }

  /** Lo del teléfono sí trae el texto. Si llega después de la marca, la
   *  reemplaza. */
  async completar(canal: Canal, m: MensajeQueLlega): Promise<boolean> {
    if (canal.tipo !== 'whatsapp' || m.sentido !== 'sale' || m.editado)
      return false;
    const chat = await this.recientes(canal, m.contacto, m.enviadoEn);
    if (!chat) return false;
    const salio = await this.repo.loQueSalio(chat.id, canal.company_id);
    const marca = salio.find(
      (x) => x.id_externo === m.id && x.texto === DESDE_META,
    );
    if (!marca) return false;
    if (m.adjuntos.length)
      await this.repo.guardarAdjuntos(marca.id, canal.company_id, m.adjuntos);
    return this.repo.corregir(canal, m);
  }
}
