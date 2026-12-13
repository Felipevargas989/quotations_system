/**
 * CERRAR CABAÑAS EN ALOHA (doc 26 §5.2 y §5.4; Felipe, 30-11-2026). Puro:
 * no lee la base ni Aloha.
 *
 * - Las noches son las del evento y no se cambian a mano (Felipe,
 *   13-12-2026: «si el evento es del 10 al 14, el 10 el check-in y el 14 el
 *   check-out»). Un evento de un solo día es esa noche.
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

/** Por el nombre del servicio, no por la categoría: «Ticket Diario» (entrada
 *  por el día) está en «Servicios de alojamiento» y nadie duerme. */
const esAlojamiento = (c: CasillaDeServicios) =>
  (c.items ?? []).some((i) => ES_ALOJAMIENTO.test(i?.nombre ?? ''));

const DIA = 24 * 60 * 60 * 1000;

/** «2026-12-14» más `dias` días. La fecha del evento es medianoche UTC. */
const sumarDias = (fecha: string, dias: number) =>
  new Date(Date.parse(`${fecha.slice(0, 10)}T00:00:00Z`) + dias * DIA)
    .toISOString()
    .slice(0, 10);

/** Las noches de un evento: llega el primer día y sale el último. */
export interface Noches {
  llegada: string;
  salida: string;
}

export const nochesDelEvento = (
  inicio: string | null | undefined,
  fin: string | null | undefined,
): Noches | null => {
  if (!inicio) return null;
  const llegada = sumarDias(inicio, 0);
  const ultimo = fin ? sumarDias(fin, 0) : llegada;
  return {
    llegada,
    salida: ultimo > llegada ? ultimo : sumarDias(inicio, 1),
  };
};

const personasAlojadas = (casillas: CasillaDeServicios[]) =>
  Math.max(
    0,
    ...casillas.map((c) =>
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

export const tieneAlojamiento = (
  casillas: CasillaDeServicios[] | null | undefined,
) => (casillas ?? []).some(esAlojamiento);

/** Las noches del evento y las personas: las alojadas o, sin alojamiento
 *  en la cotización (un evento con desayuno al que después le suman
 *  cabañas; Felipe, 01-12-2026), las de la casilla con más. */
export const propuestaDeCabanas = (
  inicio: string | null | undefined,
  fin: string | null | undefined,
  casillas: CasillaDeServicios[] | null | undefined,
): PropuestaDeCabanas | null => {
  const noches = nochesDelEvento(inicio, fin);
  if (!noches) return null;
  const todas = casillas ?? [];
  const conAlojamiento = todas.filter(esAlojamiento);
  return {
    ...noches,
    noches: Math.round(
      (Date.parse(noches.salida) - Date.parse(noches.llegada)) / DIA,
    ),
    personas: conAlojamiento.length
      ? personasAlojadas(conAlojamiento)
      : Math.max(0, ...todas.map((c) => c.people ?? 0)),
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
