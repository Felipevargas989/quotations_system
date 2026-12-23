// Leer un aviso sin confiar en su forma.
export type Obj = Record<string, unknown>;
export const obj = (v: unknown): Obj =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : {};
export const lista = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
export const id = (v: unknown): string | null =>
  typeof v === 'string' || typeof v === 'number' ? String(v) : null;
