import type { Mensaje } from '../conversaciones.repository';
import { montosDe } from '../sugerencias/lo-que-sugiere';

// Lo que BelIA entrega para reservar se compara con lo que el cliente
// escribió: un correo o un teléfono inventado crearía una reserva a nombre de
// nadie, y Aloha le escribiría a un desconocido.

const llano = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

const dichoPor = (mensajes: Mensaje[], sentido: Mensaje['sentido']) =>
  mensajes
    .filter(
      (m) =>
        m.sentido === sentido && m.estado !== 'borrado' && m.estado !== 'fallo',
    )
    .map((m) => m.texto ?? '');

export interface Huesped {
  nombre: string;
  apellido: string;
  telefono: string;
  correo: string;
}

/** El teléfono con su país: uno chileno puede venir sin el +56. */
const conPais = (telefono: string): string | null => {
  const n = telefono.replace(/\D/g, '');
  if (/^9\d{8}$/.test(n)) return `+56${n}`;
  if (/^569\d{8}$/.test(n)) return `+${n}`;
  return telefono.trim().startsWith('+') && n.length >= 10 && n.length <= 15
    ? `+${n}`
    : null;
};

/** Los datos del huésped, o qué le falta pedir. */
export const huespedDe = (
  pedido: Record<string, unknown>,
  mensajes: Mensaje[],
): Huesped | { problema: string } => {
  const dato = (k: string) =>
    typeof pedido[k] === 'string' ? pedido[k].replace(/\s+/g, ' ').trim() : '';
  const escrito = dichoPor(mensajes, 'entra');
  const palabras = new Set(
    llano(escrito.join(' '))
      .split(/[^a-z0-9]+/)
      .filter(Boolean),
  );
  const loEscribio = (t: string) =>
    Boolean(t) &&
    llano(t)
      .split(/[^a-z0-9]+/)
      .filter(Boolean)
      .every((p) => palabras.has(p));

  const nombre = dato('nombre');
  const apellido = dato('apellido');
  if (!loEscribio(nombre) || !loEscribio(apellido))
    return { problema: 'Falta el nombre y el apellido: pídeselos.' };

  const correo = dato('correo').toLowerCase();
  if (
    !/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(correo) ||
    !escrito.some((t) =>
      t
        .toLowerCase()
        .split(/[\s,;:<>()]+/)
        .some((p) => p.replace(/[.!?]+$/, '') === correo),
    )
  )
    return { problema: 'Falta el correo, o no es el que escribió: pídeselo.' };

  const telefono = conPais(dato('telefono'));
  if (
    !telefono ||
    !escrito.some((t) => t.replace(/\D/g, '').includes(telefono.slice(-8)))
  )
    return {
      problema: 'Falta el teléfono, o no es el que escribió: pídeselo.',
    };
  return { nombre, apellido, telefono, correo };
};

/** La ficha que ya tiene en Aloha: mismo correo y mismo nombre. El correo solo
 *  no basta, una familia o una empresa comparten el suyo. */
export const fichaDe = (
  r: { nombre: string; correo: string },
  visto: unknown,
): string | null => {
  const items = (visto as { items?: unknown } | null)?.items;
  const nombre = llano(r.nombre).split(/\s+/)[0];
  const suya = (Array.isArray(items) ? (items as unknown[]) : [])
    .map((x) => (x ?? {}) as { id?: unknown; label?: unknown; email?: unknown })
    .find(
      (h) =>
        typeof h.id === 'string' &&
        typeof h.email === 'string' &&
        typeof h.label === 'string' &&
        h.email.toLowerCase() === r.correo &&
        llano(h.label).split(/\s+/)[0] === nombre,
    );
  return (suya?.id as string | undefined) ?? null;
};

/** Que el cliente haya visto ese total antes de aceptar. */
export const yaVioElTotal = (total: number, mensajes: Mensaje[]): boolean =>
  dichoPor(mensajes, 'sale').some((t) => montosDe(t).includes(total));
