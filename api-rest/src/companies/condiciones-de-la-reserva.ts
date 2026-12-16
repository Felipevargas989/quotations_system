/**
 * LAS CONDICIONES DE LA RESERVA (Felipe, 16-12-2026; migración 252): la hoja
 * que va al final de cada cotización, como parte íntegra de ella. El texto es
 * de cada empresa. Acá se limpia lo que llega de la pantalla y lo que sale por
 * las puertas públicas: sin ningún punto escrito, null (la hoja no sale).
 */
export interface PuntoDeCondiciones {
  titulo: string;
  texto: string;
}
export interface CondicionesDeLaReserva {
  puntos: PuntoDeCondiciones[];
  cierre: PuntoDeCondiciones | null;
}

const MAX_PUNTOS = 30;

const punto = (v: unknown): PuntoDeCondiciones | null => {
  const p = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const limpio = (t: unknown, tope: number) =>
    typeof t === 'string' ? t.trim().slice(0, tope) : '';
  const titulo = limpio(p.titulo, 120);
  const texto = limpio(p.texto, 1500);
  return titulo || texto ? { titulo, texto } : null;
};

export const condicionesLimpias = (
  v: unknown,
): CondicionesDeLaReserva | null => {
  if (!v || typeof v !== 'object') return null;
  const { puntos, cierre } = v as { puntos?: unknown; cierre?: unknown };
  const lista = (Array.isArray(puntos) ? puntos : [])
    .map(punto)
    .filter((p): p is PuntoDeCondiciones => p !== null)
    .slice(0, MAX_PUNTOS);
  return lista.length ? { puntos: lista, cierre: punto(cierre) } : null;
};

/** Las que lleva UNA cotización: lo aceptado antes de que existieran, no. */
export const condicionesDe = (
  q: { sin_condiciones?: boolean | null },
  deLaEmpresa: unknown,
) => (q.sin_condiciones ? null : condicionesLimpias(deLaEmpresa));
