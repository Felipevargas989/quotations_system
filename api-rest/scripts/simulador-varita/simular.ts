/**
 * EL SIMULADOR EN SECO DE LA VARITA «ORDENAR PAGOS» (Felipe, 11-12-2026:
 * «veamos la historia, simulemos cómo se comportaría el ordenar con los
 * eventos ya cargados y pagados en producción, y luego definimos bordes y
 * reglas»).
 *
 * Corre la MISMA lógica de la varita (`OrdenarPagosService.proponer`, la
 * del motor, sin copiarla) sobre los eventos de una base, y NO ESCRIBE
 * NADA: ni pagos, ni cuotas, ni bitácora, ni fotos del plan, ni la caché
 * de lecturas. Tampoco llama a la IA: lo que no está en la caché de
 * lecturas se cuenta como «falta leer» (una lectura de IA por comprobante).
 *
 * Dos formas de darle los datos (las dos de solo lectura):
 *  1. Una foto en JSON (recomendada): correr `foto.sql` (y `foto-extras.sql`
 *     si la base tiene las tablas de la varita) y guardar el resultado.
 *        SIM_FOTO=foto.json [SIM_FOTO_EXTRAS=extras.json]
 *  2. Directo a una base por variables de entorno (solo SELECT):
 *        SIM_SUPABASE_URL=… SIM_SUPABASE_KEY=… SIM_EMPRESA=1
 *
 * Opcionales: SIM_EVENTOS=495,496 (por número; por defecto todos),
 * SIM_CUOTA_CHICA=50000 (una cuota por cobrar menor que esto es «chica»),
 * SIM_SALIDA=carpeta (deja resultado.json y resumen.md; por defecto, la
 * carpeta actual).
 *
 * Correr, desde api-rest/:
 *   npx ts-node -r tsconfig-paths/register --transpile-only \
 *     scripts/simulador-varita/simular.ts
 */
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { mkdirSync, readFileSync, writeFileSync } from 'fs';
import { join } from 'path';
import 'reflect-metadata';
import { rutaDelComprobante } from '../../src/payments/comprobantes/leer-comprobante';
import { LoQueSobraService } from '../../src/payments/ordenar/lo-que-sobra.service';
import { OrdenarPagosService } from '../../src/payments/ordenar/ordenar-pagos.service';

// ───────────────────────── la foto ─────────────────────────

interface Pieza {
  id: number;
  amount: number | string;
  pago_grupo: string | null;
  transaction_date: string | null;
  created_at: string | null;
  payment_method: string | null;
  notes: string | null;
  receipt_photo_url: string | null;
}
interface Cuota {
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
interface Evento {
  id: string;
  quotation_number: number;
  quotation_status: string;
  total_amount: number | string;
  company_id: number;
  cuotas: Cuota[];
  reembolsos: { amount: number | string; is_paid: boolean }[];
}
interface Foto {
  company_id: number;
  eventos: Evento[];
  /** Rutas de los comprobantes que están en el almacenamiento. null = no se
   *  sabe (la búsqueda va archivo por archivo con `existe`). */
  archivos: string[] | null;
}
interface Extras {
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
function leerJson<T>(archivo: string, columna: string): T {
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
function soloLectura(client: SupabaseClient): SupabaseClient {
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

async function todas<T>(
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

async function fotoDesdeLaBase(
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

// ───────────────────────── la simulación ─────────────────────────

const pesos = (v: number | string | null | undefined) =>
  Math.round(Number(v) || 0);
const silencio = {
  setContext: () => undefined,
  info: () => undefined,
  debug: () => undefined,
  warn: () => undefined,
  error: () => undefined,
};

/** Cada pendiente de la varita, por tipo (el texto es el del motor). */
/** Por qué se detiene cuando no es por los comprobantes (el motivo). */
function tipoDeMotivo(texto: string | null): string | null {
  if (!texto) return null;
  // Por los comprobantes: el detalle va en los pendientes.
  if (/necesita su comprobante/.test(texto)) return null;
  if (/arregla el plan/.test(texto)) return 'plan_no_suma_el_total';
  if (/anulado/.test(texto)) return 'anulado';
  if (/aceptado o realizado/.test(texto)) return 'no_aceptado';
  return 'otro_motivo';
}

function tipoDePendiente(texto: string): string {
  if (/no tiene comprobante/.test(texto)) return 'sin_comprobante';
  if (/no se puede abrir/.test(texto)) return 'archivo_no_esta';
  if (/no alcancé a leer/.test(texto)) return 'falta_leer';
  if (/no parece un comprobante/.test(texto)) return 'no_es_comprobante';
  if (/no se lee/.test(texto)) return 'ilegible';
  if (/comprobante dice/.test(texto)) return 'no_calza_con_lo_cargado';
  return 'otro';
}

interface ResultadoDelEvento {
  numero: number;
  id: string;
  estado: string;
  total: number;
  pagado: number;
  reembolsado: number;
  cuotasActuales: number;
  pagosRegistrados: number;
  planActual: unknown[];
  resultado: string;
  motivo: string | null;
  tipoDeMotivo: string | null;
  pendientes: { tipo: string; texto: string }[];
  planPropuesto: {
    pagos: { numero: number }[];
    saldos: { amount: number }[];
  } | null;
  corregidos: { pago: number; antes?: number; despues: number }[];
  sobra: { sobra: number } | null;
  cuotasChicas: { n: number; monto: number; vence: string }[];
  avisos: string[];
}

export async function simular(
  foto: Foto,
  extras: Extras,
  existe: (ruta: string) => Promise<boolean>,
  opciones: { eventos?: number[]; cuotaChica: number },
) {
  const empresa = foto.company_id;
  const porId = new Map(foto.eventos.map((e) => [e.id, e]));
  const cache = new Map(extras.lecturas.map((l) => [l.ruta, l]));
  const lecturasQueFaltan = new Set<string>();
  const archivosQueNoEstan = new Set<string>();

  // Los repositorios de mentira: leen la foto y no escriben nada.
  const noEscribe = (que: string) => () => {
    throw new Error(`El simulador no escribe (${que}).`);
  };
  const pagosRepo = {
    findAllPaymentsFromQuotation: (ids: string[]) =>
      Promise.resolve({
        data: ids.flatMap((id) => porId.get(id)?.cuotas ?? []),
        error: null,
      }),
    moverPieza: noEscribe('moverPieza'),
    removeTransactionsByIds: noEscribe('removeTransactionsByIds'),
    updatePayment: noEscribe('updatePayment'),
    removePayment: noEscribe('removePayment'),
  };
  const ordenarRepo = {
    lecturas: (_e: number, rutas: string[]) =>
      Promise.resolve(
        rutas.filter((r) => cache.has(r)).map((r) => cache.get(r)!),
      ),
    // Sin descargar: si el archivo no está, «no se abre»; si está, se
    // devuelve vacío y el lector de mentira lo cuenta como «falta leer».
    descargarComprobante: async (ruta: string) => {
      if (!(await existe(ruta))) {
        archivosQueNoEstan.add(ruta);
        throw new Error('el archivo no está');
      }
      return Buffer.alloc(0);
    },
    guardarLectura: () => Promise.resolve(),
    adicionalCobrado: (_e: number, qid: string) =>
      Promise.resolve(
        extras.adicionales
          .filter((a) => a.quotation_id === qid)
          .reduce((s, a) => s + pesos(a.monto), 0),
      ),
    adicionalDelRegistro: () => Promise.resolve(0),
    guardarFoto: noEscribe('guardarFoto'),
    crearCuota: noEscribe('crearCuota'),
    anotarAdicional: noEscribe('anotarAdicional'),
    anotarAdicionalDelRegistro: noEscribe('anotarAdicionalDelRegistro'),
  };
  // Sin IA: cada comprobante que no está en la caché es una lectura que
  // haría la varita de verdad. La varita lo trata como «no alcancé a leer».
  const lector = {
    leer: (_a: Buffer, nombre: string, _m: null, _e: number, qid: string) => {
      const ruta = [...(porId.get(qid)?.cuotas ?? [])]
        .flatMap((c) => c.payment_transactions)
        .map((t) => rutaDelComprobante(t.receipt_photo_url, empresa, qid))
        .find((r) => r?.endsWith(`/${nombre}`));
      if (ruta) lecturasQueFaltan.add(ruta);
      return Promise.reject(new Error('en seco: no se lee con IA'));
    },
  };
  const refunds = {
    findByQuotation: (_e: number, qid: string) =>
      Promise.resolve(porId.get(qid)?.reembolsos ?? []),
    create: noEscribe('refunds.create'),
    registrar: noEscribe('refunds.registrar'),
  };
  const quotations = {
    findOne: (id: string) => Promise.resolve({ data: porId.get(id) ?? null }),
  };
  const loQueSobra = new LoQueSobraService(
    ordenarRepo as never,
    refunds as never,
    silencio as never,
  );
  const varita = new OrdenarPagosService(
    ordenarRepo as never,
    pagosRepo as never,
    {} as never,
    quotations as never,
    lector as never,
    loQueSobra,
    silencio as never,
    undefined,
  );

  const elegidos = foto.eventos.filter(
    (e) => !opciones.eventos || opciones.eventos.includes(e.quotation_number),
  );
  const resultados: ResultadoDelEvento[] = [];
  for (const e of elegidos) {
    const total = pesos(e.total_amount);
    const piezas = e.cuotas.flatMap((c) => c.payment_transactions);
    const pagado = piezas.reduce((s, p) => s + pesos(p.amount), 0);
    const reembolsado = e.reembolsos.reduce((s, r) => s + pesos(r.amount), 0);
    const planActual = e.cuotas.map((c) => ({
      n: c.payment_number,
      monto: pesos(c.amount),
      vence: String(c.due_date).slice(0, 10),
      estado: c.status,
      pagos: c.payment_transactions.map((t) => ({
        id: t.id,
        monto: pesos(t.amount),
        fecha: String(t.transaction_date ?? '').slice(0, 10),
        medio: t.payment_method,
        comprobante: Boolean(t.receipt_photo_url),
      })),
    }));
    const base = {
      numero: e.quotation_number,
      id: e.id,
      estado: e.quotation_status,
      total,
      pagado,
      reembolsado,
      cuotasActuales: e.cuotas.length,
      pagosRegistrados: new Set(
        piezas.map((p) => p.pago_grupo ?? `solo-${p.id}`),
      ).size,
      planActual,
    };
    try {
      const r = await varita.proponer(e.id, empresa);
      const resultado = !r.puede
        ? 'detenido'
        : r.yaOrdenado
          ? 'ya_ordenado'
          : 'ordenaria';
      const corregidos = r.pagos
        .filter((p) => p.cargado !== undefined)
        .map((p) => ({
          pago: p.numero,
          antes: p.cargado,
          despues: p.transferencia ?? p.monto,
        }));
      const cuotasChicas = r.saldos
        .filter((s) => s.amount > 0 && s.amount < opciones.cuotaChica)
        .map((s) => ({
          n: s.payment_number,
          monto: s.amount,
          vence: s.due_date,
        }));
      resultados.push({
        ...base,
        resultado,
        motivo: r.motivo ?? null,
        tipoDeMotivo: tipoDeMotivo(r.motivo ?? null),
        pendientes: r.pendientes.map((t) => ({
          tipo: tipoDePendiente(t),
          texto: t,
        })),
        planPropuesto: r.puede ? { pagos: r.pagos, saldos: r.saldos } : null,
        corregidos,
        sobra: r.sobra ?? null,
        cuotasChicas,
        avisos: r.avisos,
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      resultados.push({
        ...base,
        resultado: /anulado|aceptado o realizado/.test(msg)
          ? 'no_se_ordena'
          : 'error',
        motivo: msg,
        tipoDeMotivo: tipoDeMotivo(msg),
        pendientes: [],
        planPropuesto: null,
        corregidos: [],
        sobra: null,
        cuotasChicas: [],
        avisos: [],
      });
    }
  }

  const contar = (xs: string[]) =>
    xs.reduce<Record<string, number>>(
      (m, x) => ((m[x] = (m[x] ?? 0) + 1), m),
      {},
    );
  const rutasConComprobante = new Set(
    elegidos.flatMap((e) =>
      e.cuotas
        .flatMap((c) => c.payment_transactions)
        .map((t) => rutaDelComprobante(t.receipt_photo_url, empresa, e.id))
        .filter((r): r is string => !!r),
    ),
  );
  // Los archivos que no están, sobre TODOS los comprobantes sin lectura
  // guardada (la varita para antes de abrirlos si el plan no cuadra).
  for (const r of rutasConComprobante) {
    if (!cache.has(r) && !(await existe(r))) archivosQueNoEstan.add(r);
  }
  const resumen = {
    eventos: resultados.length,
    porResultado: contar(resultados.map((r) => r.resultado)),
    detenidosPorMotivo: contar(
      resultados.map((r) => r.tipoDeMotivo).filter((x): x is string => !!x),
    ),
    pendientesPorTipo: contar(
      resultados.flatMap((r) => r.pendientes.map((p) => p.tipo)),
    ),
    eventosConPagosCorregidos: resultados.filter((r) => r.corregidos.length)
      .length,
    pagosCorregidos: resultados.reduce((s, r) => s + r.corregidos.length, 0),
    eventosConSobrante: resultados.filter((r) => r.sobra && r.sobra.sobra > 0)
      .length,
    eventosConCuotasChicas: resultados.filter((r) => r.cuotasChicas.length)
      .length,
    cuotaChicaBajoDe: opciones.cuotaChica,
    comprobantes: {
      conArchivo: rutasConComprobante.size,
      yaLeidosEnCache: [...rutasConComprobante].filter((r) => cache.has(r))
        .length,
      // Las que la varita pediría a la IA (una por comprobante). La varita
      // de verdad lee hasta 12 por apretón y las guarda: no se pagan dos veces.
      lecturasDeIaQueHaria: [...rutasConComprobante].filter(
        (r) => !cache.has(r) && !archivosQueNoEstan.has(r),
      ).length,
      archivosQueNoEstan: archivosQueNoEstan.size,
    },
  };
  return { resumen, resultados, lecturasQueFaltan: [...lecturasQueFaltan] };
}

function resumenEnTexto(
  r: Awaited<ReturnType<typeof simular>>,
  origen: string,
): string {
  const s = r.resumen;
  const filas = (m: Record<string, number>) =>
    Object.entries(m)
      .sort((a, b) => b[1] - a[1])
      .map(([k, v]) => `| ${k} | ${v} |`)
      .join('\n');
  const det = r.resultados
    .map(
      (e) =>
        `| ${e.numero} | ${e.estado} | ${e.resultado} | ${e.cuotasActuales} → ${
          e.planPropuesto
            ? e.planPropuesto.pagos.length + e.planPropuesto.saldos.length
            : '—'
        } | ${e.corregidos.map((c) => `${c.antes}→${c.despues}`).join(', ') || '—'} | ${
          e.sobra ? e.sobra.sobra : '—'
        } | ${e.cuotasChicas.map((c) => c.monto).join(', ') || '—'} | ${
          [...new Set(e.pendientes.map((p) => p.tipo))].join(', ') ||
          e.tipoDeMotivo ||
          '—'
        } |`,
    )
    .join('\n');
  return `# Simulador en seco de la varita

Origen: ${origen}. No se escribió nada ni se llamó a la IA.

## Resumen (${s.eventos} eventos)

| Resultado | Eventos |
|---|---|
${filas(s.porResultado)}

| Se detiene por el plan | Eventos |
|---|---|
${filas(s.detenidosPorMotivo) || '| — | 0 |'}

| Se detiene por los comprobantes | Pagos |
|---|---|
${filas(s.pendientesPorTipo) || '| — | 0 |'}

| Otros | |
|---|---|
| Eventos con pagos corregidos al comprobante | ${s.eventosConPagosCorregidos} (${s.pagosCorregidos} pagos) |
| Eventos con sobrante | ${s.eventosConSobrante} |
| Eventos con cuotas chicas (< $${s.cuotaChicaBajoDe.toLocaleString('es-CL')}) | ${s.eventosConCuotasChicas} |
| Comprobantes con archivo | ${s.comprobantes.conArchivo} |
| Ya leídos (en la caché) | ${s.comprobantes.yaLeidosEnCache} |
| Lecturas de IA que haría (1 por comprobante) | ${s.comprobantes.lecturasDeIaQueHaria} |
| Archivos que no están | ${s.comprobantes.archivosQueNoEstan} |

## Por evento

| N° | Estado | Resultado | Cuotas antes → después | Corregidos (antes→después) | Sobra | Cuotas chicas | Por qué se detiene |
|---|---|---|---|---|---|---|---|
${det}
`;
}

async function main() {
  const salida = process.env.SIM_SALIDA ?? '.';
  const eventos = process.env.SIM_EVENTOS
    ? process.env.SIM_EVENTOS.split(',').map((x) => Number(x.trim()))
    : undefined;
  const cuotaChica = Number(process.env.SIM_CUOTA_CHICA ?? 50000);
  let foto: Foto;
  let extras: Extras = { lecturas: [], adicionales: [] };
  let existe: (r: string) => Promise<boolean>;
  let origen: string;
  if (process.env.SIM_FOTO) {
    foto = leerJson<Foto>(process.env.SIM_FOTO, 'foto');
    if (process.env.SIM_FOTO_EXTRAS)
      extras = leerJson<Extras>(process.env.SIM_FOTO_EXTRAS, 'extras');
    const archivos = new Set(foto.archivos ?? []);
    existe = (r) => Promise.resolve(archivos.has(r));
    origen = `foto ${process.env.SIM_FOTO}`;
  } else if (process.env.SIM_SUPABASE_URL && process.env.SIM_SUPABASE_KEY) {
    const db = soloLectura(
      createClient(process.env.SIM_SUPABASE_URL, process.env.SIM_SUPABASE_KEY, {
        auth: { persistSession: false },
      }),
    );
    const empresa = Number(process.env.SIM_EMPRESA ?? 1);
    const host = new URL(process.env.SIM_SUPABASE_URL).host.split('.')[0];
    console.log(`Leyendo la base ${host}, empresa ${empresa} (solo lectura)…`);
    ({ foto, extras, existe } = await fotoDesdeLaBase(db, empresa));
    origen = `base ${host}, empresa ${empresa}`;
  } else {
    throw new Error(
      'Falta SIM_FOTO (la foto en JSON) o SIM_SUPABASE_URL + SIM_SUPABASE_KEY.',
    );
  }
  const r = await simular(foto, extras, existe, { eventos, cuotaChica });
  mkdirSync(salida, { recursive: true });
  writeFileSync(join(salida, 'resultado.json'), JSON.stringify(r, null, 2));
  const texto = resumenEnTexto(r, origen);
  writeFileSync(join(salida, 'resumen.md'), texto);
  console.log(texto);
}

if (require.main === module) {
  main().catch((e: unknown) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
