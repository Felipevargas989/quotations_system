/**
 * ¿El error es que todavía no corre la migración? (revisión del
 * 11-12-2026, mejora 4). Solo una tabla o una columna que no existe se
 * acepta en silencio (las migraciones 241 y 242 en una base que aún no las
 * tiene). Cualquier otro error —una caída pasajera, un permiso— corta: si
 * no, se decidiría dos veces lo ya decidido o se propondría devolver el
 * adicional.
 *
 * Códigos: 42P01 tabla inexistente y 42703 columna inexistente (Postgres);
 * PGRST205 tabla y PGRST204 columna que no están en el esquema (PostgREST).
 */
const FALTA_LA_MIGRACION = new Set(['42P01', '42703', 'PGRST204', 'PGRST205']);

export const faltaLaMigracion = (error: unknown): boolean =>
  typeof error === 'object' &&
  error !== null &&
  FALTA_LA_MIGRACION.has(String((error as { code?: unknown }).code));
