/**
 * EL CONECTOR DE ALOHA, SOLO PARA LEER (doc 26 §7). Habla MCP con
 * `mcp.hospitality.aloha.co` y usa UNA herramienta: `get_bookings`. No hay
 * ninguna que escriba: `LEER` es la única que se llama.
 */
const MCP = 'https://mcp.hospitality.aloha.co/mcp';
const LEER = 'get_bookings';
export const TOPE_POR_LECTURA = 25;

export interface ReservaDelConector {
  id: string;
  canal: string | null;
  nota: string | null;
  pagos: { monto: number; moneda: string; metodo: string; entra: boolean }[];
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
            monto: Number(monto.amount ?? 0) || 0,
            moneda: texto(monto.currency) ?? 'CLP',
            metodo: valor(p.method) ?? '',
            entra: valor(p.direction) !== 'out',
          };
        }),
      },
    ];
  });
};

/** Lo que no pasó por el mesón, en la moneda dada: transferencia, pago web
 *  de Aloha o lo que cobró el canal. */
export const pagadoFuera = (r: ReservaDelConector, moneda: string) =>
  Math.max(
    0,
    Math.round(
      r.pagos
        .filter(
          (p) =>
            p.moneda === moneda &&
            ['bank_transfer', 'aloha', 'channel'].includes(p.metodo),
        )
        .reduce((s, p) => s + (p.entra ? p.monto : -p.monto), 0),
    ),
  );

export class SinPermiso extends Error {}

export async function leerReservas(
  permiso: string,
  ids: string[],
): Promise<ReservaDelConector[]> {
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
      throw new Error(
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
  const r = await pedir({
    id: 2,
    method: 'tools/call',
    params: {
      name: LEER,
      arguments: { booking_ids: ids.slice(0, TOPE_POR_LECTURA) },
    },
  });
  const bloques = Array.isArray(r?.content) ? (r.content as unknown[]) : [];
  const dicho = texto(registro(bloques[0]).text);
  if (r?.isError)
    throw new Error(`El conector de Aloha dijo: ${dicho ?? 'error'}`);
  return reservasDe(r?.structuredContent ?? JSON.parse(dicho ?? '{}'));
}
