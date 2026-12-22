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
  /** La moneda de los tres montos (medido el 14-12-2026): las de Booking
   *  llegan en «USD». */
  currency?: string | null;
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
    /** Doc 19 §9.81: el teléfono del huésped, si Aloha lo trae. */
    phone?: string | null;
  } | null;
  /** El contacto de la reserva, si no es el del huésped (§9.81). */
  contact_email?: string | null;
  contact_phone?: string | null;
}

/** Una cabaña (tipo) como la entrega `GET /units`. */
export interface UnidadDeAloha {
  id: string;
  name: string;
  max_adults?: number | null;
  max_occupancy?: number | null;
}

/** Lo libre de un tipo de cabaña, de `GET /availability`. */
export interface LibreDeAloha {
  unit_id: string;
  name: string;
  available: boolean;
  remaining_capacity: number;
}

/** Una tarifa del canal «api», noche por noche, de `GET /rates`. */
export interface TarifaDeAloha {
  rate_plan_id: string;
  name: string;
  days: {
    date: string;
    price: string | number;
    currency: string;
    min_stay?: number | null;
  }[];
}

export interface EstadiaACotizar {
  unit_id: string;
  rate_plan_id: string;
  /** El día de llegada y el de salida. */
  start_date: string;
  end_date: string;
  adults: number;
}

/** El valor exacto de una estadía, de `POST /quote`. No reserva nada. */
export interface CotizacionDeAloha {
  currency: string;
  total_with_tax: string | number;
  nightly: { date: string; amount: string | number }[];
}

/** Para cerrar una cabaña: una reserva a $0 en la tarifa de grupos. */
export interface ReservaDeGrupo {
  unitId: string;
  llegada: string;
  salida: string;
  adultos: number;
  /** El cliente del evento: va como nombre del huésped, sin correo. */
  nombre: string;
  /** «Eventia C-447 · Club…»: va como apellido, para verla en Aloha. */
  detalle: string;
  /** Una por cabaña y cotización: si se reintenta, Aloha no duplica. */
  llaveUnica: string;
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

  /** La tarifa «Eventia · grupos» (canal API, $0) con que se cierran las
   *  cabañas (doc 26 §5.4). Sin ella no se cierra nada. */
  get tarifaDeGrupos(): string {
    return (this.config.get<string>('ALOHA_TARIFA_GRUPOS') ?? '').trim();
  }

  get puedeCerrar(): boolean {
    return this.conectado && Boolean(this.tarifaDeGrupos);
  }

  private async pedir<T>(
    ruta: string,
    opciones: {
      metodo?: 'GET' | 'POST';
      cuerpo?: unknown;
      llave?: string;
    } = {},
  ): Promise<T> {
    if (!this.conectado)
      throw new Error('Falta ALOHA_API_KEY o ALOHA_PROPIEDAD en el motor');
    const respuesta = await fetch(`${API}${ruta}`, {
      method: opciones.metodo ?? 'GET',
      headers: {
        Authorization: `Bearer ${this.llave}`,
        'X-Property': this.propiedad,
        Accept: 'application/json',
        ...(opciones.cuerpo !== undefined
          ? { 'Content-Type': 'application/json' }
          : {}),
        ...(opciones.llave ? { 'Idempotency-Key': opciones.llave } : {}),
      },
      body:
        opciones.cuerpo !== undefined
          ? JSON.stringify(opciones.cuerpo)
          : undefined,
      signal: AbortSignal.timeout(10_000),
    });
    if (!respuesta.ok)
      throw new Error(`Aloha respondió ${respuesta.status} en ${ruta}`);
    const json = (await respuesta.json()) as { data?: T };
    if (json?.data === undefined) throw new Error(`Aloha no devolvió ${ruta}`);
    return json.data;
  }

  unidades(): Promise<UnidadDeAloha[]> {
    return this.pedir<UnidadDeAloha[]>('/units');
  }

  libres(llegada: string, salida: string): Promise<LibreDeAloha[]> {
    const q = new URLSearchParams({ start: llegada, end: salida });
    return this.pedir<LibreDeAloha[]>(`/availability?${q.toString()}`);
  }

  /** Los precios de una cabaña entre la primera y la ÚLTIMA NOCHE (no el
   *  día de salida). Solo trae las tarifas del canal «api». */
  async tarifas(
    unidadId: string,
    primeraNoche: string,
    ultimaNoche: string,
  ): Promise<TarifaDeAloha[]> {
    const q = new URLSearchParams({ from: primeraNoche, to: ultimaNoche });
    q.append('unit_ids[]', unidadId);
    const filas = await this.pedir<
      { unit_id: string; rate_plans: TarifaDeAloha[] }[]
    >(`/rates?${q.toString()}`);
    return filas.find((f) => f.unit_id === unidadId)?.rate_plans ?? [];
  }

  cotizar(estadia: EstadiaACotizar): Promise<CotizacionDeAloha> {
    return this.pedir<CotizacionDeAloha>('/quote', {
      metodo: 'POST',
      cuerpo: estadia,
    });
  }

  /** Crea y confirma la reserva que cierra una cabaña. Ya bloquea al
   *  crearla; la confirmación la deja firme. */
  async cerrarCabana(r: ReservaDeGrupo): Promise<ReservaDeAlohaApi> {
    if (!this.tarifaDeGrupos)
      throw new Error('Falta ALOHA_TARIFA_GRUPOS en el motor');
    const creada = await this.pedir<ReservaDeAlohaApi>('/bookings', {
      metodo: 'POST',
      llave: r.llaveUnica,
      cuerpo: {
        unit_id: r.unitId,
        rate_plan_id: this.tarifaDeGrupos,
        start_date: r.llegada,
        end_date: r.salida,
        adults: Math.max(1, r.adultos),
        guest: {
          first_name: r.nombre.slice(0, 80) || 'Grupo',
          last_name: r.detalle.slice(0, 80),
        },
      },
    });
    if (!esIdDeReserva(creada?.id))
      throw new Error('Aloha no devolvió la reserva creada');
    if (creada.status === 'confirmed') return creada;
    try {
      return await this.pedir<ReservaDeAlohaApi>(
        `/bookings/${creada.id}/confirm`,
        { metodo: 'POST', llave: `${r.llaveUnica}-confirmar`, cuerpo: {} },
      );
    } catch (e) {
      // Sin confirmar ya bloquea la cabaña y Eventia no la anota: se
      // cancela para no dejarla tomada sin que nadie lo sepa.
      await this.cancelarReserva(creada.id).catch(() => undefined);
      throw e;
    }
  }

  cancelarReserva(id: string): Promise<ReservaDeAlohaApi> {
    if (!esIdDeReserva(id))
      throw new Error('Ese no es un id de reserva de Aloha');
    return this.pedir<ReservaDeAlohaApi>(`/bookings/${id}/cancel`, {
      metodo: 'POST',
      llave: `eventia-cancelar-${id}`,
      cuerpo: { reason: 'Se deshizo desde Eventia' },
    });
  }

  /** Las reservas que llegan entre esos días, pagadas o no, en cualquier
   *  estado (doc 26 §7). Son pocas: 14 cabañas por día a lo más. */
  llegadas(desde: string, hasta: string): Promise<ReservaDeAlohaApi[]> {
    const q = new URLSearchParams({ from: desde, to: hasta, per_page: '200' });
    return this.pedir<ReservaDeAlohaApi[]>(`/bookings?${q.toString()}`);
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
