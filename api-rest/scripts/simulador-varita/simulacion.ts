// LA SIMULACIÓN: la misma `OrdenarPagosService.proponer` del motor sobre
// la foto, con repositorios de mentira que leen y nunca escriben.
import { rutaDelComprobante } from '../../src/payments/comprobantes/leer-comprobante';
import { LoQueSobraService } from '../../src/payments/ordenar/lo-que-sobra.service';
import { OrdenarPagosService } from '../../src/payments/ordenar/ordenar-pagos.service';
import type { Extras, Foto } from './foto';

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

/** Cada pendiente de la varita, por tipo (el texto es el del motor). */
function tipoDePendiente(texto: string): string {
  if (/no tiene comprobante/.test(texto)) return 'sin_comprobante';
  if (/no se puede abrir/.test(texto)) return 'archivo_no_esta';
  if (/no alcancé a leer/.test(texto)) return 'falta_leer';
  if (/no parece un comprobante/.test(texto)) return 'no_es_comprobante';
  if (/no se lee/.test(texto)) return 'ilegible';
  if (/comprobante dice/.test(texto)) return 'no_calza_con_lo_cargado';
  return 'otro';
}

export interface ResultadoDelEvento {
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
  sobra: {
    sobra: number;
    porDecidir: number;
    yaReembolsado: number;
    yaAdicional: number;
  } | null;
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

// ───────────────────────── el resumen ─────────────────────────

const RESULTADOS: Record<string, string> = {
  ordena_limpio: 'Ordena limpio',
  ordena_corrigiendo_montos: 'Ordena corrigiendo montos al comprobante',
  sobra_plata: 'Ordena y sobra plata (pide decidir)',
  ya_ordenado: 'Ya estaba ordenado',
  se_detiene: 'Se detiene',
  no_se_ordena: 'No se ordena (anulado o no aceptado)',
  error: 'Error del simulador',
};

const CAUSAS: Record<string, string> = {
  plan_no_suma_el_total: 'Las cuotas no suman el total',
  sin_comprobante: 'Pago sin comprobante',
  archivo_no_esta: 'El archivo del comprobante no está',
  falta_leer: 'Falta leer el comprobante (sin lectura)',
  no_es_comprobante: 'El archivo no parece un comprobante',
  ilegible: 'El comprobante no se lee',
  no_calza_con_lo_cargado: 'El comprobante no calza con lo cargado',
  otro: 'Otro pendiente',
  otro_motivo: 'Otro motivo',
};

/** Cómo termina un evento, en un solo tipo. */
export function tipoDeResultado(e: ResultadoDelEvento): string {
  if (e.resultado === 'detenido') return 'se_detiene';
  if (e.resultado !== 'ordenaria') return e.resultado;
  if (e.sobra && e.sobra.sobra > 0) return 'sobra_plata';
  if (e.corregidos.length) return 'ordena_corrigiendo_montos';
  return 'ordena_limpio';
}

/** Por qué se detiene (puede ser por más de una causa). */
export function causasDe(e: ResultadoDelEvento): string[] {
  if (e.resultado !== 'detenido') return [];
  const causas = new Set(e.pendientes.map((p) => p.tipo));
  if (e.tipoDeMotivo) causas.add(e.tipoDeMotivo);
  return [...causas];
}

const clp = (n: number) => `$${Math.round(n).toLocaleString('es-CL')}`;

export function resumenParaBordes(
  r: Awaited<ReturnType<typeof simular>>,
  info: { origen: string; lecturas: string[] },
): string {
  const rs = r.resultados;
  const numeros = (xs: ResultadoDelEvento[]) =>
    xs.map((e) => e.numero).join(', ') || '—';
  const porTipo = new Map<string, ResultadoDelEvento[]>();
  for (const e of rs) {
    const t = tipoDeResultado(e);
    porTipo.set(t, [...(porTipo.get(t) ?? []), e]);
  }
  const t1 = Object.keys(RESULTADOS)
    .filter((k) => porTipo.has(k))
    .map(
      (k) =>
        `| ${RESULTADOS[k]} | ${porTipo.get(k)!.length} | ${numeros(porTipo.get(k)!)} |`,
    )
    .join('\n');

  const conCorreccion = rs.filter((e) => e.corregidos.length);
  const correcciones = conCorreccion.flatMap((e) =>
    e.corregidos.map((c) => ({ e, c, dif: c.despues - (c.antes ?? 0) })),
  );
  const t2 = correcciones
    .map(
      ({ e, c, dif }) =>
        `| ${e.numero} | ${c.pago} | ${clp(c.antes ?? 0)} | ${clp(c.despues)} | ${dif > 0 ? '+' : ''}${clp(dif)} | ${tipoDeResultado(e) === 'sobra_plata' ? 'sí' : ''} |`,
    )
    .join('\n');
  const sumaSube = correcciones
    .filter((x) => x.dif > 0)
    .reduce((s, x) => s + x.dif, 0);
  const sumaBaja = correcciones
    .filter((x) => x.dif < 0)
    .reduce((s, x) => s + x.dif, 0);

  const conSobra = rs.filter((e) => e.sobra && e.sobra.sobra > 0);
  const t3 = conSobra
    .map(
      (e) =>
        `| ${e.numero} | ${clp(e.sobra!.sobra)} | ${clp(e.sobra!.yaReembolsado)} | ${clp(e.sobra!.yaAdicional)} | ${clp(e.sobra!.porDecidir)} |`,
    )
    .join('\n');

  const porCausa = new Map<string, ResultadoDelEvento[]>();
  for (const e of rs)
    for (const c of causasDe(e))
      porCausa.set(c, [...(porCausa.get(c) ?? []), e]);
  const pagosPorCausa = new Map<string, number>();
  for (const e of rs)
    for (const p of e.pendientes)
      pagosPorCausa.set(p.tipo, (pagosPorCausa.get(p.tipo) ?? 0) + 1);
  const t4 = [...porCausa.entries()]
    .sort((a, b) => b[1].length - a[1].length)
    .map(
      ([c, es]) =>
        `| ${CAUSAS[c] ?? c} | ${es.length} | ${pagosPorCausa.get(c) ?? '—'} | ${numeros(es)} |`,
    )
    .join('\n');
  const soloUna = rs.filter((e) => causasDe(e).length === 1);
  const t4b = [...new Set(soloUna.map((e) => causasDe(e)[0]))]
    .map((c) => {
      const es = soloUna.filter((e) => causasDe(e)[0] === c);
      return `| ${CAUSAS[c] ?? c} | ${es.length} | ${numeros(es)} |`;
    })
    .join('\n');

  const chicas = rs.filter((e) => e.cuotasChicas.length);
  const t5 = chicas
    .map(
      (e) =>
        `| ${e.numero} | ${e.cuotasChicas.map((c) => `${clp(c.monto)} (${c.vence})`).join(', ')} |`,
    )
    .join('\n');

  const s = r.resumen;
  const det = rs
    .map(
      (e) =>
        `| ${e.numero} | ${e.estado} | ${RESULTADOS[tipoDeResultado(e)] ?? e.resultado} | ${e.cuotasActuales} → ${
          e.planPropuesto
            ? e.planPropuesto.pagos.length + e.planPropuesto.saldos.length
            : '—'
        } | ${e.corregidos.map((c) => `${clp(c.antes ?? 0)}→${clp(c.despues)}`).join(', ') || '—'} | ${
          e.sobra && e.sobra.sobra > 0 ? clp(e.sobra.sobra) : '—'
        } | ${
          causasDe(e)
            .map((c) => CAUSAS[c] ?? c)
            .join('; ') || '—'
        } |`,
    )
    .join('\n');

  return `# Simulador de la varita «Ordenar pagos» — para definir bordes

Origen: ${info.origen}. No se escribió nada en ninguna base.

## 1. Cómo termina cada evento (${rs.length} eventos)

| Resultado | Eventos | N° |
|---|---|---|
${t1}

## 2. Ordena corrigiendo montos al comprobante

${conCorreccion.length} eventos, ${correcciones.length} pagos. Los comprobantes suben lo cargado en ${clp(sumaSube)} y lo bajan en ${clp(Math.abs(sumaBaja))}.

| N° | Pago | Cargado | Comprobante | Diferencia | También sobra |
|---|---|---|---|---|---|
${t2 || '| — | | | | | |'}

## 3. Sobra plata

${conSobra.length} eventos; sobran ${clp(conSobra.reduce((x, e) => x + e.sobra!.sobra, 0))} en total, ${clp(conSobra.reduce((x, e) => x + e.sobra!.porDecidir, 0))} por decidir.

| N° | Sobra | Ya reembolsado | Ya adicional | Por decidir |
|---|---|---|---|---|
${t3 || '| — | | | | |'}

## 4. Se detiene, por causa

Un evento puede detenerse por más de una causa (sale en cada una).

| Causa | Eventos | Pagos | N° |
|---|---|---|---|
${t4 || '| — | 0 | | |'}

Los que se detienen por UNA sola causa (es su única traba a la vista):

| Causa | Eventos | N° |
|---|---|---|
${t4b || '| — | 0 | |'}

## 5. Cuotas chicas que quedarían (< ${clp(s.cuotaChicaBajoDe)})

| N° | Cuotas |
|---|---|
${t5 || '| — | |'}

## 6. Comprobantes y lecturas

| | |
|---|---|
| Comprobantes con archivo | ${s.comprobantes.conArchivo} |
| Con lectura (caché) | ${s.comprobantes.yaLeidosEnCache} |
| Sin lectura todavía | ${s.comprobantes.lecturasDeIaQueHaria} |
| Archivos que no están | ${s.comprobantes.archivosQueNoEstan} |
${info.lecturas.map((l) => `| ${l} |`).join('\n')}

## 7. Por evento

| N° | Estado | Resultado | Cuotas antes → después | Corregidos | Sobra | Por qué se detiene |
|---|---|---|---|---|---|---|
${det}
`;
}
