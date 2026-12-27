import type { MedioDePago } from '../facturas/pago-de-la-factura';
import type { ParteDelPago } from './validacion';

/**
 * UNA VENTA PAGADA CON DOS MEDIOS (doc 19 §9.90). Puro. Se guarda en el
 * turno, no en la boleta: la boleta dice un solo medio, el de la parte más
 * grande. Manda la última corrección de cada venta.
 */
export interface VentaDividida {
  documento_id: number | null;
  solicitud_id: number | null;
  /** Nulo: volvió a un solo medio. */
  partes: ParteDelPago[] | null;
  antes: { medio: MedioDePago | null; monto: number }[];
  por: string | null;
  en: string;
}

interface Venta {
  id: number;
  total: number;
  solicitud_id?: number | null;
  /** La solicitud desde la que se emitió: la venta es la misma. */
  de_solicitud?: number | null;
}

export const correccionesDeLaVenta = (
  divididas: VentaDividida[] | null | undefined,
  d: Venta,
) => {
  const solicitud = d.solicitud_id ?? d.de_solicitud ?? null;
  return (divididas ?? []).filter((v) =>
    v.solicitud_id != null
      ? v.solicitud_id === solicitud
      : !d.solicitud_id && v.documento_id === d.id,
  );
};

/** Sus partes; nulo si va entera. Si el total cambió y ya no calzan, entera:
 *  la caja nunca suma otra cosa que la venta. */
export const partesDeLaVenta = (
  divididas: VentaDividida[] | null | undefined,
  d: Venta,
): ParteDelPago[] | null => {
  const partes = correccionesDeLaVenta(divididas, d).pop()?.partes;
  return partes && partes.reduce((s, p) => s + p.monto, 0) === Number(d.total)
    ? partes
    : null;
};
