// LA FOTO DEL SIMULADOR (solo lectura): los eventos con sus cuotas y
// pagos, de un JSON (foto.sql) o directo de la base, y las credenciales.
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { existsSync, readFileSync } from 'fs';

// ───────────────────────── la foto ─────────────────────────

export interface Pieza {
  id: number;
  amount: number | string;
  pago_grupo: string | null;
  transaction_date: string | null;
  created_at: string | null;
  payment_method: string | null;
  notes: string | null;
  receipt_photo_url: string | null;
}
export interface Cuota {
  id: string;
  payment_number: number;
  amount: number | string;
  due_date: string;
  status: string;
  payment_type: string | null;
  notes: string | null;
  paid_date: string | null;
  payment_transactions: Pieza[];
}
export interface Evento {
  id: string;
  quotation_number: number;
  quotation_status: string;
  total_amount: number | string;
  company_id: number;
  cuotas: Cuota[];
  reembolsos: { amount: number | string; is_paid: boolean }[];
}
export interface Foto {
  company_id: number;
  eventos: Evento[];
  /** Rutas de los comprobantes que están en el almacenamiento. null = no se
   *  sabe (la búsqueda va archivo por archivo con `existe`). */
  archivos: string[] | null;
}
export interface Extras {
  lecturas: {
    ruta: string;
    es_comprobante: boolean;
    monto: number | null;
    fecha: string | null;
    medio: string | null;
  }[];
  adicionales: { quotation_id: string; monto: number | string }[];
}

/** Saca el JSON de un archivo: acepta el JSON solo, la fila `[{foto: …}]`
 *  o la salida tal cual de un cliente SQL que lo envuelve en texto. */
export function leerJson<T>(archivo: string, columna: string): T {
  const texto = readFileSync(archivo, 'utf8');
  const desde = Math.min(
    ...['[', '{'].map((c) => texto.indexOf(c)).filter((i) => i >= 0),
  );
  const hasta = Math.max(texto.lastIndexOf(']'), texto.lastIndexOf('}'));
  let valor: unknown = JSON.parse(texto.slice(desde, hasta + 1));
  if (Array.isArray(valor)) valor = valor[0];
  const obj = valor as Record<string, unknown>;
  const dentro = obj[columna];
  return (
    typeof dentro === 'string' ? JSON.parse(dentro) : (dentro ?? obj)
  ) as T;
}

// ─────────── la base por variables de entorno (solo SELECT) ───────────

/** Un cliente que solo puede leer: cualquier escritura revienta. */
export function soloLectura(client: SupabaseClient): SupabaseClient {
  const prohibido = (que: string) => () => {
    throw new Error(`El simulador es de solo lectura: se intentó ${que}.`);
  };
  return new Proxy(client, {
    get(target, prop, receiver) {
      if (prop === 'rpc') return prohibido('rpc');
      if (prop === 'from') {
        return (tabla: string) => {
          const b = target.from(tabla);
          return new Proxy(b, {
            get(t, p, r) {
              if (['insert', 'update', 'upsert', 'delete'].includes(String(p)))
                return prohibido(`${String(p)} en ${tabla}`);
              return Reflect.get(t, p, r) as unknown;
            },
          });
        };
      }
      if (prop === 'storage') {
        const s = target.storage;
        return {
          from: (bucket: string) => {
            const b = s.from(bucket);
            return {
              list: b.list.bind(b),
              download: b.download.bind(b),
              upload: prohibido('upload'),
              remove: prohibido('remove'),
              move: prohibido('move'),
              copy: prohibido('copy'),
              update: prohibido('update'),
            };
          },
        };
      }
      return Reflect.get(target, prop, receiver) as unknown;
    },
  });
}

export async function todas<T>(
  pedir: (
    desde: number,
    hasta: number,
  ) => PromiseLike<{
    data: T[] | null;
    error: unknown;
  }>,
): Promise<T[]> {
  const filas: T[] = [];
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await pedir(desde, desde + 999);
    if (error) throw new Error(JSON.stringify(error));
    filas.push(...(data ?? []));
    if (!data || data.length < 1000) return filas;
  }
}

export async function fotoDesdeLaBase(
  db: SupabaseClient,
  empresa: number,
): Promise<{
  foto: Foto;
  extras: Extras;
  existe: (r: string) => Promise<boolean>;
}> {
  const cotizaciones = await todas<{
    id: string;
    quotation_number: number;
    quotation_status: string;
    total_amount: number;
    company_id: number;
  }>((d, h) =>
    db
      .from('quotations')
      .select(
        'id, quotation_number, quotation_status, total_amount, company_id',
      )
      .eq('company_id', empresa)
      .order('quotation_number')
      .range(d, h),
  );
  const ids = cotizaciones.map((q) => q.id);
  const cuotas: (Cuota & { quotation_id: string })[] = [];
  const reembolsos: {
    quotation_id: string;
    amount: number;
    is_paid: boolean;
  }[] = [];
  for (let i = 0; i < ids.length; i += 200) {
    const lote = ids.slice(i, i + 200);
    cuotas.push(
      ...(await todas<Cuota & { quotation_id: string }>((d, h) =>
        db
          .from('payments')
          .select(
            'id, quotation_id, payment_number, amount, due_date, status, payment_type, notes, paid_date, payment_transactions(id, amount, pago_grupo, transaction_date, created_at, payment_method, notes, receipt_photo_url)',
          )
          .in('quotation_id', lote)
          .range(d, h),
      )),
    );
    reembolsos.push(
      ...(await todas<{
        quotation_id: string;
        amount: number;
        is_paid: boolean;
      }>((d, h) =>
        db
          .from('refunds')
          .select('quotation_id, amount, is_paid')
          .in('quotation_id', lote)
          .range(d, h),
      )),
    );
  }
  const eventos: Evento[] = cotizaciones
    .map((q) => ({
      ...q,
      cuotas: cuotas
        .filter((c) => c.quotation_id === q.id)
        .sort((a, b) => a.payment_number - b.payment_number),
      reembolsos: reembolsos.filter((r) => r.quotation_id === q.id),
    }))
    .filter((e) => e.cuotas.some((c) => c.payment_transactions.length > 0));

  // Lo de la varita, si la base ya lo tiene (si no, sin caché ni adicional).
  const extras: Extras = { lecturas: [], adicionales: [] };
  const lect = await db
    .from('lecturas_de_comprobantes')
    .select('ruta, es_comprobante, monto, fecha, medio')
    .eq('company_id', empresa)
    .limit(100000);
  if (!lect.error) extras.lecturas = (lect.data ?? []) as Extras['lecturas'];
  else
    console.warn(
      '  (sin caché de lecturas en esta base: todo es «falta leer»)',
    );
  for (const [tabla, columna] of [
    ['fotos_del_plan_de_pagos', 'adicional_cobrado'],
    ['adicionales_cobrados', 'monto'],
  ]) {
    const r = await db
      .from(tabla)
      .select(`quotation_id, ${columna}`)
      .eq('company_id', empresa)
      .limit(100000);
    if (r.error) continue;
    for (const f of (r.data ?? []) as unknown as Record<string, unknown>[]) {
      const monto = Number(f[columna]) || 0;
      if (monto > 0)
        extras.adicionales.push({
          quotation_id: String(f.quotation_id),
          monto,
        });
    }
  }
  const carpetas = new Map<string, Set<string>>();
  const existe = async (ruta: string) => {
    const i = ruta.lastIndexOf('/');
    const carpeta = ruta.slice(0, i);
    if (!carpetas.has(carpeta)) {
      const { data } = await db.storage
        .from('payment-receipts')
        .list(carpeta, { limit: 1000 });
      carpetas.set(carpeta, new Set((data ?? []).map((o) => o.name)));
    }
    return carpetas.get(carpeta)!.has(ruta.slice(i + 1));
  };
  return {
    foto: { company_id: empresa, eventos, archivos: null },
    extras,
    existe,
  };
}

// ───────────────────────── las credenciales ─────────────────────────

/**
 * Las credenciales, sin imprimirlas nunca. Si `SIM_ENV_ARCHIVO` apunta a un
 * archivo «NOMBRE=valor» (como un .env), se lee por dentro y llena solo lo
 * que no venga ya en el entorno. Acepta los nombres del simulador y los
 * del motor (los mismos que usa api-rest en Railway).
 */
export function credenciales(): {
  url: string | null;
  llave: string | null;
  anthropic: boolean;
} {
  const archivo = process.env.SIM_ENV_ARCHIVO;
  if (archivo) {
    if (!existsSync(archivo)) throw new Error(`No existe SIM_ENV_ARCHIVO.`);
    for (const linea of readFileSync(archivo, 'utf8').split(/\r?\n/)) {
      const m = /^\s*(?:export\s+)?([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(linea);
      if (!m || process.env[m[1]]) continue;
      process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
    }
  }
  const url = process.env.SIM_SUPABASE_URL || process.env.SUPABASE_URL || null;
  const llave =
    process.env.SIM_SUPABASE_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    null;
  return { url, llave, anthropic: !!process.env.ANTHROPIC_API_KEY?.trim() };
}

/** El cliente de solo lectura a la base y al almacenamiento. */
export function baseDeSoloLectura(url: string, llave: string) {
  return soloLectura(
    createClient(url, llave, { auth: { persistSession: false } }),
  );
}

/** El nombre corto de la base (el subdominio), para decir cuál se leyó. */
export const nombreDeLaBase = (url: string) => new URL(url).host.split('.')[0];
