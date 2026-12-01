/**
 * CERRAR CABAÑAS EN ALOHA (doc 26 §5.2 y §5.4; Felipe, 30-11-2026). Puro:
 * no lee la base ni Aloha.
 *
 * - Las noches salen de las casillas con alojamiento de la cotización: la
 *   casilla del día N es la noche de la fecha del evento + (N − 1). Se
 *   cierra desde la primera noche hasta la mañana siguiente a la última.
 * - Las personas alojadas, de la casilla con más personas.
 * - La sugerencia llena primero las cabañas más grandes que haya libres,
 *   hasta alcanzar las camas; quien acepta la corrige en el modal.
 */

/** Una casilla de servicios variables como la guarda el cotizador. */
export interface CasillaDeServicios {
  day?: number | null;
  people?: number | null;
  category?: string | null;
  items?: { nombre?: string | null; quantity?: number | null }[] | null;
}

export interface PropuestaDeCabanas {
  /** Primera noche, «2026-12-14». */
  llegada: string;
  /** La mañana siguiente a la última noche (como la salida de Aloha). */
  salida: string;
  noches: number;
  personas: number;
}

export interface TipoDeCabana {
  unit_id: string;
  nombre: string;
  /** Camas: personas por cabaña (máximo de adultos en Aloha). */
  capacidad: number;
  /** Cuántas quedan libres esas noches en Aloha. */
  libres: number;
}

const ES_ALOJAMIENTO = /alojamiento|hospedaje/i;

const esAlojamiento = (c: CasillaDeServicios) =>
  ES_ALOJAMIENTO.test(c.category ?? '') ||
  (c.items ?? []).some((i) => ES_ALOJAMIENTO.test(i?.nombre ?? ''));

const DIA = 24 * 60 * 60 * 1000;

/** «2026-12-14» más `dias` días. La fecha del evento es medianoche UTC. */
const sumarDias = (fecha: string, dias: number) =>
  new Date(Date.parse(`${fecha.slice(0, 10)}T00:00:00Z`) + dias * DIA)
    .toISOString()
    .slice(0, 10);

export const propuestaDeCabanas = (
  fechaDelEvento: string | null | undefined,
  casillas: CasillaDeServicios[] | null | undefined,
): PropuestaDeCabanas | null => {
  if (!fechaDelEvento) return null;
  const conAlojamiento = (casillas ?? []).filter(esAlojamiento);
  if (conAlojamiento.length === 0) return null;
  const dias = conAlojamiento.map((c) => Math.max(1, Math.floor(c.day ?? 1)));
  const primero = Math.min(...dias);
  const ultimo = Math.max(...dias);
  const personas = Math.max(
    0,
    ...conAlojamiento.map((c) =>
      Math.max(
        c.people ?? 0,
        ...(c.items ?? []).map((i) =>
          ES_ALOJAMIENTO.test(i?.nombre ?? '') && (i?.quantity ?? 0) > 1
            ? (i?.quantity ?? 0)
            : 0,
        ),
      ),
    ),
  );
  return {
    llegada: sumarDias(fechaDelEvento, primero - 1),
    salida: sumarDias(fechaDelEvento, ultimo),
    noches: ultimo - primero + 1,
    personas,
  };
};

/** Sin alojamiento en la cotización (un evento con desayuno al que después
 *  le suman cabañas; Felipe, 01-12-2026): la noche del evento, con las
 *  personas de la casilla con más. Quien cierra corrige las fechas. */
export const propuestaSinAlojamiento = (
  fechaDelEvento: string | null | undefined,
  casillas: CasillaDeServicios[] | null | undefined,
): PropuestaDeCabanas | null => {
  if (!fechaDelEvento) return null;
  return {
    llegada: sumarDias(fechaDelEvento, 0),
    salida: sumarDias(fechaDelEvento, 1),
    noches: 1,
    personas: Math.max(0, ...(casillas ?? []).map((c) => c.people ?? 0)),
  };
};

/** Cuántas cabañas de cada tipo, las más grandes primero, hasta alcanzar
 *  las camas (o hasta que no queden libres). */
export const sugerirCabanas = (
  personas: number,
  tipos: TipoDeCabana[],
): Record<string, number> => {
  const cantidades: Record<string, number> = {};
  let faltan = Math.max(0, personas);
  const porTamano = [...tipos].sort((a, b) => b.capacidad - a.capacidad);
  for (const t of porTamano) cantidades[t.unit_id] = 0;
  for (const t of porTamano) {
    if (faltan <= 0 || t.capacidad <= 0) break;
    const n = Math.min(t.libres, Math.floor(faltan / t.capacidad));
    cantidades[t.unit_id] = n;
    faltan -= n * t.capacidad;
  }
  // Lo que sobra (menos de una cabaña grande): la más chica libre que
  // alcance, o la más chica libre.
  if (faltan > 0) {
    const chicas = [...porTamano]
      .reverse()
      .filter((t) => t.libres > (cantidades[t.unit_id] ?? 0));
    const elegida = chicas.find((t) => t.capacidad >= faltan) ?? chicas[0];
    if (elegida) cantidades[elegida.unit_id] += 1;
  }
  return cantidades;
};

/** Las camas que suman unas cantidades. */
export const camas = (
  cantidades: Record<string, number>,
  tipos: TipoDeCabana[],
) => tipos.reduce((s, t) => s + (cantidades[t.unit_id] ?? 0) * t.capacidad, 0);
