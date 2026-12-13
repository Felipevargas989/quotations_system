import type { CierreDeCabana } from './cierres.repository';
import type { Noches, TipoDeCabana } from './propuesta';

/**
 * ¿CABEN LAS CABAÑAS EN LA FECHA NUEVA? (doc 26 §5.5; Felipe, 13-12-2026).
 * Puro: no lee la base ni Aloha.
 *
 * Al correr un evento unos días, parte de las noches se repiten. En esas,
 * Aloha muestra ocupadas las cabañas del propio evento; por eso las noches
 * se miran por tramos y en cada uno se suman las suyas.
 */

type Cerrada = Pick<CierreDeCabana, 'unit_id' | 'llegada' | 'salida'>;

/** Cuántas cabañas de cada tipo hay que mover. */
export const contar = (cerradas: Cerrada[]): Record<string, number> => {
  const n: Record<string, number> = {};
  for (const c of cerradas) n[c.unit_id] = (n[c.unit_id] ?? 0) + 1;
  return n;
};

/** Las noches nuevas, cortadas donde empiezan o terminan las de hoy. */
export const tramosDe = (ahora: Noches, cerradas: Cerrada[]): Noches[] => {
  const cortes = [
    ahora.llegada,
    ...cerradas
      .flatMap((c) => [c.llegada, c.salida])
      .filter((f) => f > ahora.llegada && f < ahora.salida),
    ahora.salida,
  ];
  const unicos = [...new Set(cortes)].sort();
  return unicos
    .slice(0, -1)
    .map((llegada, i) => ({ llegada, salida: unicos[i + 1] }));
};

/** Lo que falta en un tramo, contando como libres las del propio evento, y
 *  si además faltaría sin soltarlas primero. */
export const faltanEn = (
  tramo: Noches,
  pedidas: Record<string, number>,
  cerradas: Cerrada[],
  tipos: Pick<TipoDeCabana, 'unit_id' | 'libres'>[],
) => {
  const propias = contar(
    cerradas.filter(
      (c) => c.llegada <= tramo.llegada && c.salida >= tramo.salida,
    ),
  );
  const conLasPropias: Record<string, number> = {};
  let sinLasPropias = false;
  for (const [unidad, n] of Object.entries(pedidas)) {
    const libres = tipos.find((t) => t.unit_id === unidad)?.libres ?? 0;
    conLasPropias[unidad] = Math.max(0, n - libres - (propias[unidad] ?? 0));
    if (n > libres) sinLasPropias = true;
  }
  return { conLasPropias, sinLasPropias };
};
