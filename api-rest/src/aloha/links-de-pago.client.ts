import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/** La API de pagos de Aloha: otra que la de reservas, con su propia llave. */
const API = 'https://api.aloha.co/api/external/v1/payment-links';
/** El id del link es el final de su dirección (medido el 22-12-2026). */
const DIRECCION =
  /^https:\/\/checkout\.aloha\.co\/s\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/;

/**
 * ANULAR UN LINK DE PAGO (doc 28 §23). Con `ALOHA_PAGOS_KEY`, la llave que
 * Felipe creó en Aloha. Sin ella no anula nada.
 */
@Injectable()
export class LinksDePagoClient {
  constructor(private readonly config: ConfigService) {}

  private get llave() {
    return (this.config.get<string>('ALOHA_PAGOS_KEY') ?? '').trim();
  }

  /** Lo anula y dice en qué quedó. Si Aloha no deja, puede ser porque lo
   *  acaban de pagar: devuelve el estado que tiene. */
  async anular(url: string): Promise<string> {
    const id = DIRECCION.exec(url)?.[1];
    if (!id) throw new Error('Esa no es la dirección de un link de Aloha');
    if (!this.llave) throw new Error('Falta ALOHA_PAGOS_KEY en el motor');
    const r = await this.pedir('DELETE', id);
    if (r.ok) return 'cancelled';
    if (r.status !== 422)
      throw new Error(`Aloha respondió ${r.status} al anular el link`);
    const visto = await this.pedir('GET', id);
    const json = (visto.ok ? await visto.json() : null) as {
      data?: { status?: unknown };
    } | null;
    const estado = json?.data?.status;
    if (typeof estado !== 'string')
      throw new Error('Aloha no dijo en qué está el link');
    return estado;
  }

  private pedir(method: 'GET' | 'DELETE', id: string) {
    return fetch(`${API}/${id}`, {
      method,
      headers: { 'X-API-KEY': this.llave, Accept: 'application/json' },
      signal: AbortSignal.timeout(10_000),
    });
  }
}
