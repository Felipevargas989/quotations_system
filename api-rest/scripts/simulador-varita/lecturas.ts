// LAS LECTURAS DEL SIMULADOR: la caché en disco (por ruta del comprobante),
// el conteo sin gastar (--contar) y la lectura con la MISMA pieza de la
// varita (`LeerComprobanteService.leer`: mismo modelo, mismas
// instrucciones, mismo esquema) y la misma regla para guardar lo leído
// (`lecturaParaGuardar`). Nada se escribe en ninguna base: ni la lectura
// ni el uso de la IA (la pieza se arma sin `UsoDeIaService`).
import type Anthropic from '@anthropic-ai/sdk';
import type { SupabaseClient } from '@supabase/supabase-js';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'fs';
import {
  costoDelUso,
  MODELO_HAIKU,
  usoDeLaRespuesta,
} from '../../src/oportunidades/analisis/comun';
import { rutaDelComprobante } from '../../src/payments/comprobantes/leer-comprobante';
import { LeerComprobanteService } from '../../src/payments/comprobantes/leer-comprobante.service';
import { lecturaParaGuardar } from '../../src/payments/ordenar/ordenar-pagos.service';
import { BUCKET_PRIVADO } from '../../src/storage/storage.service';
import type { Evento, Extras } from './foto';

/** Lo que se sabe de un comprobante, como lo guarda la varita. */
export interface LecturaEnDisco {
  ruta: string;
  es_comprobante: boolean;
  monto: number | null;
  fecha: string | null;
  medio: string | null;
  /** US$ que costó leerlo (solo las leídas por el simulador). */
  costo?: number;
  leida?: string;
}

export interface CacheEnDisco {
  modelo: string;
  lecturas: Record<string, LecturaEnDisco>;
  /** Rutas cuyo archivo no está en el almacenamiento. */
  noEstan: string[];
}

/** Lo que cuesta un comprobante cuando todavía no hay ninguno medido:
 *  la cuenta del doc 20 §27 («unos US$0,002 por comprobante»). */
export const COSTO_ESTIMADO_POR_LECTURA = 0.002;

export function abrirCache(archivo: string): CacheEnDisco {
  if (!existsSync(archivo))
    return { modelo: MODELO_HAIKU, lecturas: {}, noEstan: [] };
  return JSON.parse(readFileSync(archivo, 'utf8')) as CacheEnDisco;
}

/** Se guarda después de cada lectura: si se corta, se sigue desde aquí. */
export function guardarCache(archivo: string, cache: CacheEnDisco) {
  writeFileSync(`${archivo}.tmp`, JSON.stringify(cache, null, 1));
  renameSync(`${archivo}.tmp`, archivo);
}

/** La caché de la base (si la hay) más la del disco: la del disco manda. */
export function lecturasJuntas(
  extras: Extras,
  cache: CacheEnDisco,
): Extras['lecturas'] {
  const todas = new Map(extras.lecturas.map((l) => [l.ruta, l]));
  for (const l of Object.values(cache.lecturas)) todas.set(l.ruta, l);
  return [...todas.values()];
}

/** Cada comprobante de los eventos, una vez por ruta, con su evento. */
export function comprobantesDe(eventos: Evento[], empresa: number) {
  const vistos = new Map<string, { ruta: string; evento: Evento }>();
  for (const e of eventos) {
    for (const t of e.cuotas.flatMap((c) => c.payment_transactions)) {
      const ruta = rutaDelComprobante(t.receipt_photo_url, empresa, e.id);
      if (ruta && !vistos.has(ruta)) vistos.set(ruta, { ruta, evento: e });
    }
  }
  return [...vistos.values()];
}

/** Los que faltan leer: sin lectura en ninguna caché. */
export function porLeer(
  eventos: Evento[],
  empresa: number,
  extras: Extras,
  cache: CacheEnDisco,
) {
  const ya = new Set(lecturasJuntas(extras, cache).map((l) => l.ruta));
  const noEstan = new Set(cache.noEstan);
  return comprobantesDe(eventos, empresa).filter(
    (c) => !ya.has(c.ruta) && !noEstan.has(c.ruta),
  );
}

/** US$ por lectura: el promedio de lo ya medido, o la cuenta del doc 20. */
export function costoPorLectura(cache: CacheEnDisco): {
  costo: number;
  medido: boolean;
} {
  const medidas = Object.values(cache.lecturas)
    .map((l) => l.costo)
    .filter((c): c is number => typeof c === 'number');
  if (!medidas.length)
    return { costo: COSTO_ESTIMADO_POR_LECTURA, medido: false };
  return {
    costo: medidas.reduce((s, c) => s + c, 0) / medidas.length,
    medido: true,
  };
}

const silencio = {
  setContext: () => undefined,
  info: () => undefined,
  debug: () => undefined,
  warn: () => undefined,
  error: () => undefined,
};

/** La pieza de la varita, tal cual, que además anota lo que costó. */
class LectorQueMide extends LeerComprobanteService {
  ultimoCosto = 0;
  private envuelto = false;

  constructor() {
    // Sin repositorio (leer() no lo usa) y sin UsoDeIaService: el uso de la
    // IA del simulador no se anota en ninguna base.
    super({} as never, silencio as never, undefined);
  }

  protected cliente(): Anthropic {
    const c = super.cliente();
    if (!this.envuelto) {
      this.envuelto = true;
      const original = c.messages.parse.bind(c.messages) as (
        ...a: unknown[]
      ) => Promise<{ usage: Anthropic.Usage }>;
      (c.messages as unknown as { parse: unknown }).parse = async (
        ...a: unknown[]
      ) => {
        const r = await original(...a);
        this.ultimoCosto = costoDelUso(usoDeLaRespuesta(r.usage), MODELO_HAIKU);
        return r;
      };
    }
    return c;
  }
}

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Lee los que faltan, de a uno, con pausa entre cada uno. El archivo se
 * baja del almacenamiento (solo GET) y lo lee la pieza de la varita. Cada
 * lectura se guarda en el disco al momento.
 */
export async function leerLosQueFaltan(opciones: {
  db: SupabaseClient;
  /** Los que faltan leer (`porLeer`, sin los que no están). */
  pendientes: { ruta: string; evento: Evento }[];
  empresa: number;
  cache: CacheEnDisco;
  archivoCache: string;
  maximo: number;
  pausaMs: number;
  avisar: (texto: string) => void;
}) {
  const { db, empresa, cache, archivoCache, avisar } = opciones;
  const lista = opciones.pendientes.slice(0, opciones.maximo);
  const lector = new LectorQueMide();
  let leidas = 0;
  let costo = 0;
  let fallidas = 0;
  let seguidas = 0;
  for (const [i, { ruta, evento }] of lista.entries()) {
    const n = `${i + 1}/${lista.length} · evento ${evento.quotation_number}`;
    const bajada = await db.storage.from(BUCKET_PRIVADO).download(ruta);
    if (bajada.error || !bajada.data) {
      cache.noEstan.push(ruta);
      guardarCache(archivoCache, cache);
      avisar(`${n}: el archivo no está.`);
      await esperar(opciones.pausaMs);
      continue;
    }
    const archivo = Buffer.from(await bajada.data.arrayBuffer());
    try {
      lector.ultimoCosto = 0;
      const r = await lector.leer(
        archivo,
        ruta.split('/').pop() ?? ruta,
        null,
        empresa,
        evento.id,
      );
      cache.lecturas[ruta] = {
        ruta,
        ...lecturaParaGuardar(r),
        costo: lector.ultimoCosto,
        leida: new Date().toISOString(),
      };
      guardarCache(archivoCache, cache);
      leidas += 1;
      costo += lector.ultimoCosto;
      seguidas = 0;
      avisar(`${n}: leído (US$${lector.ultimoCosto.toFixed(4)}).`);
    } catch (error) {
      // Igual que la varita: una lectura que falla queda sin leer (y se
      // intenta de nuevo en la próxima corrida).
      fallidas += 1;
      seguidas += 1;
      avisar(
        `${n}: no se pudo leer (${error instanceof Error ? error.message : 'error'}).`,
      );
      if (seguidas >= 5) {
        avisar(
          'Cinco fallas seguidas: me detengo (revisa la llave o el saldo).',
        );
        break;
      }
    }
    await esperar(opciones.pausaMs);
  }
  return { intentadas: lista.length, leidas, fallidas, costo };
}
