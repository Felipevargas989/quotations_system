import { mismoOferente } from '../comparacion/comparacion';
import {
  type EstadoEnElActa,
  ESTADOS_EN_EL_ACTA,
  type EvaluacionLeida,
} from './evaluacion';

// LO QUE DICE EL ACTA, JUNTO A LO QUE SE HABÍA PRONOSTICADO (decisión 165,
// 14-12). Quién es la empresa y qué se había pronosticado de cada oferente
// lo pone el motor, no la IA. El pronóstico queda guardado con la lectura:
// si después se vuelve a comparar, se sigue viendo el que había.

/** Lo que se usa de una comparación de ofertas. */
export type ComparacionParaElActa = {
  lineas?: Array<{ nombre: string; oferentes: OferenteDeAntes[] }>;
  oferentes?: OferenteDeAntes[];
} | null;

type OferenteDeAntes = {
  nombre: string;
  corto?: string;
  es_tuya?: boolean;
  puntaje?: number;
  probabilidad?: number;
  cumple_bases?: string;
};

export type Pronostico = {
  puntaje: number | null;
  probabilidad: number | null;
  cumple_bases: 'si' | 'no' | 'dudoso' | null;
};

export type OferenteDelActa = {
  nombre: string;
  es_tuya: boolean;
  precio: string;
  estado: EstadoEnElActa;
  por_que_fuera: string;
  /** Uno por criterio; null si el acta no lo trae. */
  puntos: Array<number | null>;
  total: number | null;
  /** null: no estaba en la comparación, o no hubo. */
  pronostico: Pronostico | null;
};

export type EvaluacionDelActa = {
  fecha: string | null;
  lineas: Array<{
    nombre: string;
    criterios: Array<{ nombre: string; maximo: number | null }>;
    oferentes: OferenteDelActa[];
    que_lo_definio: string;
  }>;
};

/** Las líneas de la comparación; una de antes de la decisión 125 es una. */
const lineasDe = (c: ComparacionParaElActa) =>
  c?.lineas?.length
    ? c.lineas
    : c?.oferentes?.length
      ? [{ nombre: '', oferentes: c.oferentes }]
      : [];

/** Los oferentes de la comparación, cada uno una vez. */
export const nombresDeLaComparacion = (c: ComparacionParaElActa): string[] => [
  ...new Set(lineasDe(c).flatMap((l) => l.oferentes.map((o) => o.nombre))),
];

const numero = (n: unknown): number | null =>
  typeof n === 'number' && Number.isFinite(n) ? n : null;

const igual = (a: string, b: string) =>
  a.trim().toLowerCase() === b.trim().toLowerCase();

const CUMPLE = ['si', 'no', 'dudoso'] as const;

/** El cuadro del acta, limpio y con el pronóstico de cada uno; null si el
 *  acta no dice quién ofertó. `empresa`: su razón social. */
export function cruzarLaEvaluacion(
  leida: EvaluacionLeida | null | undefined,
  comparacion: ComparacionParaElActa,
  empresa: string | null,
): EvaluacionDelActa | null {
  const deAntes = lineasDe(comparacion);
  const todos = deAntes.flatMap((l) => l.oferentes);
  const tuya = todos.find((o) => o.es_tuya)?.nombre ?? null;
  const lineas = (leida?.lineas ?? []).flatMap((l) => {
    const criterios = l.criterios
      .filter((c) => c.nombre.trim())
      .map((c) => ({ nombre: c.nombre.trim(), maximo: numero(c.maximo) }));
    // El pronóstico es de la misma línea; con una sola a cada lado, es esa.
    const suLinea =
      deAntes.length === 1 && leida?.lineas.length === 1
        ? deAntes[0]
        : deAntes.find((d) => igual(d.nombre, l.nombre));
    const oferentes = l.oferentes
      .filter((o) => o.nombre.trim())
      .map((o): OferenteDelActa => {
        const nombre = o.nombre.trim();
        const copiado = o.en_la_comparacion.trim();
        const es = (d: OferenteDeAntes) =>
          todos.some((t) => igual(t.nombre, copiado))
            ? igual(d.nombre, copiado)
            : mismoOferente(d.nombre, nombre);
        const antes = suLinea?.oferentes.find(es) ?? null;
        return {
          nombre,
          es_tuya:
            (todos.find(es)?.es_tuya ?? false) ||
            [tuya, empresa].some((e) => !!e && mismoOferente(e, nombre)),
          precio: o.precio.trim(),
          estado: ESTADOS_EN_EL_ACTA.includes(o.estado) ? o.estado : 'evaluada',
          por_que_fuera: o.estado === 'fuera' ? o.por_que_fuera.trim() : '',
          puntos: criterios.map((_, i) => numero(o.puntos[i])),
          total: numero(o.total),
          pronostico: antes
            ? {
                puntaje: numero(antes.puntaje),
                probabilidad: numero(antes.probabilidad),
                cumple_bases:
                  CUMPLE.find((x) => x === antes.cumple_bases) ?? null,
              }
            : null,
        };
      });
    return oferentes.length > 0
      ? [
          {
            nombre: l.nombre.trim(),
            criterios,
            oferentes,
            que_lo_definio: l.que_lo_definio.trim(),
          },
        ]
      : [];
  });
  if (lineas.length === 0) return null;
  const fecha = leida?.fecha.trim() ?? '';
  return {
    fecha: /^\d{4}-\d{2}-\d{2}$/.test(fecha) ? fecha : null,
    lineas,
  };
}
