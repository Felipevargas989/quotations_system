import type { User } from 'src/users/entities/user.entity';
import { SalidaDelChat } from '../salida.service';

export const USUARIO = {
  id: 'u1',
  company_id: 1,
  full_name: 'Persona de Prueba',
  role: 'administrador',
} as User;

/** Un chat que no pide cotizar nada. */
export const SIN_COTIZACION = {
  guardada: () => Promise.resolve(null),
  paraBelia: () => Promise.resolve(null),
  seCotiza: () => Promise.resolve(null),
  telefonoDe: () => null,
} as never;

/** Sin respuestas guardadas que BelIA use. */
export const SIN_GUARDADAS = {
  paraBelia: () => Promise.resolve([]),
  documento: () => Promise.resolve(null),
} as never;

/** Los adjuntos de los otros canales se abren como siempre. */
export const SIN_CORREO = {
  conCopia: (
    _chat: unknown,
    m: { adjuntos: unknown[] } | undefined,
    cual: number,
  ) => Promise.resolve(m?.adjuntos[cual]),
} as never;

/** Ningún teléfono recibe los avisos del equipo. */
export const SIN_AVISOS = {
  esElEquipo: () => Promise.resolve(false),
  conMotivo: (_e: number, lista: object[]) =>
    Promise.resolve(lista.map((c) => ({ ...c, pendiente: null }))),
  noLlego: () => Promise.resolve(),
} as never;

/** La salida de verdad y un chat sin cotización, para armar la bandeja. */
export const salidaYCotizaciones = (
  env: Record<string, string | undefined>,
  repo: unknown,
  meta: unknown = {},
  archivos: unknown = {},
) =>
  [
    new SalidaDelChat(
      { get: (k: string) => env[k] } as never,
      repo as never,
      meta as never,
      archivos as never,
      SIN_CORREO,
    ),
    { delChat: () => Promise.resolve(null) } as never,
    SIN_GUARDADAS,
    SIN_AVISOS,
  ] as const;
