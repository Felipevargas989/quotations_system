/**
 * EL CONECTOR DE ALOHA (doc 26 §7). Habla MCP con
 * `mcp.hospitality.aloha.co`. Solo se pueden llamar las herramientas de estas
 * dos listas, y las de `Escritura` solo por `paraReservar` (doc 28 §22).
 */
const MCP = 'https://mcp.hospitality.aloha.co/mcp';
export type Lectura =
  | 'get_bookings'
  | 'get_booking_folios'
  | 'check_availability'
  | 'quote_stay'
  | 'list_guests'
  | 'get_guest'
  | 'get_payment_links'
  | 'get_pricing_calendar';
export type Escritura =
  | 'prepare_create_booking'
  | 'prepare_create_payment_link'
  | 'prepare_add_charge'
  | 'prepare_change_booking_status'
  | 'confirm_action';
/** Llama una herramienta y devuelve lo que trajo. */
export type Llamar<H extends string = Lectura> = (
  herramienta: H,
  datos: Record<string, unknown>,
) => Promise<unknown>;
export const TOPE_POR_LECTURA = 25;

/** Un pago de la reserva. El anulado sigue viniendo como si nada: quién se
 *  anuló lo dice solo el aviso (medido el 28-12-2026, doc 26 §7.5). */
export interface PagoDelConector {
  id: string | null;
  monto: number;
  moneda: string;
  metodo: string;
  entra: boolean;
  /** El día del pago, «2026-12-26»; Aloha no da la hora. */
  dia: string | null;
}

export interface ReservaDelConector {
  id: string;
  canal: string | null;
  nota: string | null;
  pagos: PagoDelConector[];
}

/** La respuesta, venga como JSON o como flujo de eventos. */
export const mensajeDe = (texto: string, tipo: string, id: number): unknown => {
  const candidatos = tipo.includes('text/event-stream')
    ? texto
        .split(/\r?\n\r?\n/)
        .map((evento) =>
          evento
            .split(/\r?\n/)
            .filter((l) => l.startsWith('data:'))
            .map((l) => l.slice(5).trim())
            .join('\n'),
        )
        .filter(Boolean)
    : [texto];
  for (const c of candidatos) {
    const json = JSON.parse(c) as { id?: unknown };
    if (json?.id === id) return json;
  }
  throw new Error('El conector de Aloha no respondió el pedido');
};

const registro = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
const texto = (v: unknown): string | null =>
  typeof v === 'string' && v ? v : null;
const valor = (v: unknown) => texto(registro(v).value) ?? texto(v);

const diaDe = (v: unknown) =>
  /^\d{4}-\d{2}-\d{2}/.exec(texto(v) ?? '')?.[0] ?? null;

/** Las reservas de `get_bookings` (forma medida el 16-12-2026). */
export const reservasDe = (contenido: unknown): ReservaDelConector[] => {
  const items = registro(contenido).items;
  if (!Array.isArray(items)) return [];
  return items.flatMap((x: unknown) => {
    const r = registro(x);
    const id = texto(r.id);
    if (!id) return [];
    const pagos = Array.isArray(r.payments) ? (r.payments as unknown[]) : [];
    return [
      {
        id,
        canal: valor(r.channel),
        nota: texto(registro(r.notes).text) ?? texto(r.notes),
        pagos: pagos.map((y) => {
          const p = registro(y);
          const monto = registro(p.amount);
          return {
            id: texto(p.id),
            monto: Number(monto.amount ?? 0) || 0,
            moneda: texto(monto.currency) ?? 'CLP',
            metodo: valor(p.method) ?? '',
            entra: valor(p.direction) !== 'out',
            dia: diaDe(p.paid_at),
          };
        }),
      },
    ];
  });
};

/** ¿Este pago ya suma por la caja? (doc 26 §7.5) */
export type EnLaCaja = (reservaId: string, pago: PagoDelConector) => boolean;

/** Lo que no pasó por la caja, en la moneda dada: transferencia, pago web
 *  de Aloha o lo que cobró el canal. */
export const pagadoFuera = (
  r: ReservaDelConector,
  moneda: string,
  enLaCaja: EnLaCaja = () => false,
) =>
  Math.max(
    0,
    Math.round(
      r.pagos
        .filter(
          (p) =>
            p.moneda === moneda &&
            ['bank_transfer', 'aloha', 'channel'].includes(p.metodo) &&
            !enLaCaja(r.id, p),
        )
        .reduce((s, p) => s + (p.entra ? p.monto : -p.monto), 0),
    ),
  );

export class SinPermiso extends Error {}
/** Aloha contestó que no: lo pedido no se hizo. */
export class RechazoDeAloha extends Error {}

/** Abre una sesión con Aloha; sirve para varias llamadas. */
export async function abrirSesion(
  permiso: string,
): Promise<Llamar<Lectura | Escritura>> {
  let sesion: string | null = null;
  const pedir = async (cuerpo: Record<string, unknown>) => {
    const r = await fetch(MCP, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${permiso}`,
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
        ...(sesion ? { 'Mcp-Session-Id': sesion } : {}),
      },
      body: JSON.stringify({ jsonrpc: '2.0', ...cuerpo }),
      signal: AbortSignal.timeout(10_000),
    });
    if (r.status === 401 || r.status === 403)
      throw new SinPermiso(`El conector de Aloha respondió ${r.status}`);
    if (!r.ok) throw new Error(`El conector de Aloha respondió ${r.status}`);
    sesion = r.headers.get('mcp-session-id') ?? sesion;
    const crudo = await r.text();
    if (cuerpo.id === undefined) return null;
    const m = registro(
      mensajeDe(
        crudo,
        r.headers.get('content-type') ?? '',
        cuerpo.id as number,
      ),
    );
    if (m.error)
      throw new RechazoDeAloha(
        `El conector de Aloha dijo: ${texto(registro(m.error).message) ?? 'error'}`,
      );
    return registro(m.result);
  };
  await pedir({
    id: 1,
    method: 'initialize',
    params: {
      protocolVersion: '2025-06-18',
      capabilities: {},
      clientInfo: { name: 'Eventia', version: '1.0.0' },
    },
  });
  await pedir({ method: 'notifications/initialized' });
  let id = 1;
  return async (herramienta, datos) => {
    const r = await pedir({
      id: ++id,
      method: 'tools/call',
      params: { name: herramienta, arguments: datos },
    });
    const bloques = Array.isArray(r?.content) ? (r.content as unknown[]) : [];
    const dicho = texto(registro(bloques[0]).text);
    if (r?.isError)
      throw new RechazoDeAloha(
        `El conector de Aloha dijo: ${dicho ?? 'error'}`,
      );
    return r?.structuredContent ?? (JSON.parse(dicho ?? '{}') as unknown);
  };
}

export const leerReservas = async (
  llamar: Llamar,
  ids: string[],
): Promise<ReservaDelConector[]> =>
  reservasDe(
    await llamar('get_bookings', {
      booking_ids: ids.slice(0, TOPE_POR_LECTURA),
    }),
  );
