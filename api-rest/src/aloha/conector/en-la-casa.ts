import type { Llamar } from './mcp';
import { TOPE_POR_LECTURA } from './mcp';

/** Lo que la llave de Aloha no trae de una reserva: con qué tarifa duerme,
 *  los niños, la nota y lo que se le cargó (doc 28 §56). */
export interface DetalleDeReserva {
  id: string;
  tarifa: string | null;
  ninos: number;
  nota: string | null;
  cargos: { que: string; dia: string | null }[];
}

interface Reservas {
  items?: {
    id: string;
    children?: number | null;
    rate_plan?: { label?: string | null } | null;
    notes?: { text?: string | null } | null;
  }[];
}
/** Forma medida el 24-12-2026. */
interface Cuentas {
  items?: {
    booking: { id: string };
    items?: {
      source?: string;
      label?: string | null;
      service_date?: string | null;
    }[];
  }[];
}

/** De a 25, el tope de Aloha por lectura. Solo lee. */
export async function detallesDeReservas(
  llamar: Llamar,
  ids: string[],
): Promise<DetalleDeReserva[]> {
  const sale: DetalleDeReserva[] = [];
  for (let i = 0; i < ids.length; i += TOPE_POR_LECTURA) {
    const datos = { booking_ids: ids.slice(i, i + TOPE_POR_LECTURA) };
    const reservas = (await llamar('get_bookings', datos)) as Reservas;
    const cuentas = (await llamar('get_booking_folios', datos)) as Cuentas;
    for (const r of reservas.items ?? [])
      sale.push({
        id: r.id,
        tarifa: r.rate_plan?.label ?? null,
        ninos: r.children ?? 0,
        nota: r.notes?.text ?? null,
        cargos: (cuentas.items?.find((c) => c.booking.id === r.id)?.items ?? [])
          .filter((c) => c.source !== 'accommodation' && c.label)
          .map((c) => ({ que: c.label ?? '', dia: c.service_date ?? null })),
      });
  }
  return sale;
}
