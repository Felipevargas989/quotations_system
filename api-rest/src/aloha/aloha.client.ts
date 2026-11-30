import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/** La API de Hospitality (medida el 30-11-2026 con la llave de Valle del
 *  Sol). Fija a propósito: nunca se llama a la `url` que trae un aviso,
 *  que la escribe quien lo manda. */
const API = 'https://api.hospitality.aloha.co/api/external/v1';
/** Un id de reserva de Aloha es un UUID. */
const ID_DE_RESERVA =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** La reserva como la entrega `GET /bookings/:id`. */
export interface ReservaDeAlohaApi {
  id: string;
  code?: string | null;
  status?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  nights?: number | null;
  adults?: number | null;
  total_price?: string | number | null;
  paid_amount?: string | number | null;
  balance_due?: string | number | null;
  unit?: {
    name?: string | null;
    inventory?: { label?: string | null } | null;
  } | null;
  guest?: {
    first_name?: string | null;
    last_name?: string | null;
    email?: string | null;
  } | null;
}

export const esIdDeReserva = (id: unknown): id is string =>
  typeof id === 'string' && ID_DE_RESERVA.test(id);

/**
 * LA API DE ALOHA (doc 26 §4). Lee una reserva con la llave de la empresa:
 * `ALOHA_API_KEY` (la llave de API que Felipe creó en Aloha) y
 * `ALOHA_PROPIEDAD` (el id de la propiedad, cabecera `X-Property`, que la
 * llave exige). Sin las dos, no lee nada.
 */
@Injectable()
export class AlohaClient {
  constructor(private readonly config: ConfigService) {}

  get conectado(): boolean {
    return Boolean(this.llave && this.propiedad);
  }

  private get llave() {
    return (this.config.get<string>('ALOHA_API_KEY') ?? '').trim();
  }

  private get propiedad() {
    return (this.config.get<string>('ALOHA_PROPIEDAD') ?? '').trim();
  }

  async reserva(id: string): Promise<ReservaDeAlohaApi> {
    if (!esIdDeReserva(id))
      throw new Error('Ese no es un id de reserva de Aloha');
    if (!this.conectado)
      throw new Error('Falta ALOHA_API_KEY o ALOHA_PROPIEDAD en el motor');
    const respuesta = await fetch(`${API}/bookings/${id}`, {
      headers: {
        Authorization: `Bearer ${this.llave}`,
        'X-Property': this.propiedad,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(8_000),
    });
    if (!respuesta.ok)
      throw new Error(`Aloha respondió ${respuesta.status} al leer la reserva`);
    const json = (await respuesta.json()) as { data?: ReservaDeAlohaApi };
    if (!json?.data?.id) throw new Error('Aloha no devolvió la reserva');
    return json.data;
  }
}
