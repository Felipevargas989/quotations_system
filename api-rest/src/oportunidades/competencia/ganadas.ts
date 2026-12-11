import { normalizarRut } from '../historia/ganadores';
import type { OfertaLeida } from './competencia';

// LO QUE GANÓ CADA COMPETIDOR, AL DÍA (decisión 164 del doc 17). Felipe,
// 11-12-2026: «¿Por qué la sección competidores no ha actualizado al Sol de
// Quillón sus últimas licitaciones que ha ganado? (…) La idea es tenerlos
// monitoreados»; y «necesito que muestre el historial, pueden ser las
// últimas 30 o quizá agruparla de alguna forma». Elegido: en la lista, la
// última ganada y cuántas en 90 días; en la ficha, las últimas 30,
// agrupables por mes o por comprador. Y «tus competidores» son los que
// compitieron con la empresa, también en compras ágiles.
//
// Todo sale del mercado de ChileCompra (decisiones 101 y 109), no de las
// actas: `mercado_compras` trae las licitaciones y las compras ágiles del
// rubro con sus ganadores, y los crudos (`mercado_ofertas`,
// `mercado_cotizaciones`) quién ofertó en cada una.

export type TipoDeCompra = 'licitacion' | 'compra_agil';

/** Una compra del rubro que ganó un proveedor. */
export type GanadaDelMercado = {
  codigo: string;
  tipo: TipoDeCompra;
  /** La del cierre; si no la hay, la de publicación. */
  fecha: string | null;
  nombre: string | null;
  organismo_codigo: string | null;
  organismo: string | null;
  comuna: string | null;
  region: string | null;
  /** Lo que ganó él ahí. */
  monto: number | null;
  oferentes: number | null;
};

/** Lo que ganó un proveedor en el rubro: los últimos 90 días, los 3 años
 *  que guarda el mercado y la última. */
export type ResumenDeGanadas = {
  ganadas_90_dias: number;
  monto_90_dias: number;
  ganadas: number;
  monto: number;
  ultima: GanadaDelMercado | null;
};

/** Hasta cuándo llega el mercado: las licitaciones se cargan cada noche y
 *  las compras ágiles una vez al mes, los primeros días del siguiente. */
export type HastaCuando = {
  /** Día de la última carga de licitaciones (AAAA-MM-DD). */
  licitaciones: string | null;
  /** Último mes de compras ágiles cargado (AAAA-MM-01). */
  compras_agiles: string | null;
};

export const DIAS_RECIENTES = 90;
export const ULTIMAS_DE_LA_FICHA = 30;

/** El RUT como viene en los crudos de ChileCompra: con puntos, y la K a
 *  veces mayúscula y a veces minúscula (medido en producción el 11-12:
 *  BPM Eventos va «-k» y Valle del Sol «-K»). Se pregunta por todas. */
export const variantesDelRut = (rut: string): string[] => {
  const limpio = normalizarRut(rut).replace(/-/g, '');
  const m = /^(\d{1,9})([\dK])$/.exec(limpio);
  if (!m) return [];
  const cuerpo = m[1].replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const dv = m[2];
  const variantes = [`${cuerpo}-${dv}`, `${m[1]}-${dv}`];
  if (dv === 'K') variantes.push(`${cuerpo}-k`, `${m[1]}-k`);
  return variantes;
};

/** Lo de una compra que acompaña a cada oferta. */
export type CompraDelMercado = {
  codigo: string;
  tipo: TipoDeCompra;
  nombre: string | null;
  organismo_codigo: string | null;
  organismo: string | null;
  region: string | null;
  comuna: string | null;
  fecha_publicacion: string | null;
};

/** Una fila cruda: de una licitación (`mercado_ofertas`) o de una compra
 *  ágil (`mercado_cotizaciones`). */
export type OfertaCruda =
  | {
      fuente: 'licitacion';
      codigo: string;
      rut: string;
      proveedor: string | null;
      monto_ofertado: number | null;
      monto_adjudicado: number | null;
      lineas_ofertadas: number | null;
      gano: boolean | null;
    }
  | {
      fuente: 'compra_agil';
      codigo: string;
      rut: string;
      proveedor: string | null;
      monto: number | null;
      elegida: boolean | null;
    };

const numero = (x: unknown): number | null => {
  if (x === null || x === undefined || x === '') return null;
  const n = Number(x);
  return Number.isFinite(n) ? n : null;
};

/** La oferta cruda con la forma de las actas (`OfertaLeida`), para que la
 *  lista y la ficha la cuenten igual que una oferta del acta. */
export const ofertaDelMercado = (
  o: OfertaCruda,
  compra: CompraDelMercado | undefined,
): OfertaLeida => {
  const base = {
    codigo: o.codigo,
    rut: normalizarRut(o.rut),
    proveedor: (o.proveedor ?? '').trim(),
    detalle: null,
    proceso: compra?.nombre ?? null,
    organismo_codigo: compra?.organismo_codigo ?? null,
    organismo: compra?.organismo ?? null,
    region: compra?.region ?? null,
    comuna: compra?.comuna ?? null,
    fecha: compra?.fecha_publicacion?.slice(0, 10) ?? null,
  };
  if (o.fuente === 'licitacion') {
    const gano = Boolean(o.gano);
    return {
      ...base,
      total_ofertado: numero(o.monto_ofertado),
      total_adjudicado: gano ? (numero(o.monto_adjudicado) ?? 0) : 0,
      adjudicada: gano,
      lineas: numero(o.lineas_ofertadas) ?? 1,
    };
  }
  const elegida = Boolean(o.elegida);
  const monto = numero(o.monto);
  return {
    ...base,
    total_ofertado: monto,
    total_adjudicado: elegida ? (monto ?? 0) : 0,
    adjudicada: elegida,
    lineas: 1,
  };
};

/** Las ofertas de las actas y las del mercado, sin repetir la misma
 *  licitación y RUT: manda el acta (trae las líneas y lo que escribió). */
export const unirOfertas = (
  deLasActas: readonly OfertaLeida[],
  delMercado: readonly OfertaLeida[],
): OfertaLeida[] => {
  const clave = (o: OfertaLeida) => `${o.codigo}|${normalizarRut(o.rut)}`;
  const vistas = new Set(deLasActas.map(clave));
  return [...deLasActas, ...delMercado.filter((o) => !vistas.has(clave(o)))];
};

/** Una fila de `mercado_ganadas_de`. */
export type FilaGanada = GanadaDelMercado & {
  rut: string;
  proveedor: string | null;
};

export const ganadaDeLaFila = (f: FilaGanada): GanadaDelMercado => ({
  codigo: f.codigo,
  tipo: f.tipo,
  fecha: f.fecha?.slice(0, 10) ?? null,
  nombre: f.nombre,
  organismo_codigo: f.organismo_codigo,
  organismo: f.organismo,
  comuna: f.comuna,
  region: f.region,
  monto: numero(f.monto),
  oferentes: numero(f.oferentes),
});

/** Una fila de `mercado_ganadas_resumen`. */
export type FilaDelResumen = {
  rut: string;
  ganadas_desde: number | string;
  monto_desde: number | string;
  ganadas: number | string;
  monto: number | string;
};

export const resumenDeLaFila = (
  f: FilaDelResumen,
  ultima: GanadaDelMercado | null,
): ResumenDeGanadas => ({
  ganadas_90_dias: numero(f.ganadas_desde) ?? 0,
  monto_90_dias: numero(f.monto_desde) ?? 0,
  ganadas: numero(f.ganadas) ?? 0,
  monto: numero(f.monto) ?? 0,
  ultima,
});

/** El día desde el que se cuentan los 90 días (AAAA-MM-DD, en UTC). */
export const desdeDiasAtras = (dias: number, hoy = new Date()): string =>
  new Date(hoy.getTime() - dias * 86_400_000).toISOString().slice(0, 10);
