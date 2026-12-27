import type { MedioDePago } from '../facturas/pago-de-la-factura';

/**
 * VALIDAR Y APROBAR LA CAJA (doc 19 §9.89). Puro, sin base.
 *
 * Lo que informó recepción no se toca. Quien revisa valida al lado, con su
 * motivo, y la diferencia sale de lo validado. El efectivo contado no se
 * valida: se explica con movimientos.
 */
export const MEDIOS_QUE_SE_VALIDAN = [
  'debito',
  'credito',
  'transferencia',
] as const;
export type MedioValidable = (typeof MEDIOS_QUE_SE_VALIDAN)[number];

export interface Validacion {
  medio: MedioValidable;
  /** Nulo: vuelve a lo informado. */
  monto: number | null;
  motivo: string | null;
  por: string | null;
  en: string;
}

/** La que manda en ese medio: la última, si no volvió a lo informado. */
export const validacionDe = (
  validaciones: Validacion[] | null | undefined,
  medio: MedioDePago,
): (Validacion & { monto: number }) | null => {
  const ultima = (validaciones ?? []).filter((v) => v.medio === medio).pop();
  return ultima?.monto != null ? { ...ultima, monto: ultima.monto } : null;
};

export const RESULTADOS = ['aprobada', 'con_diferencia', 'observada'] as const;
export type ResultadoDeLaRevision = (typeof RESULTADOS)[number];

export interface DecisionDeLaRevision {
  /** `revisada`: de antes del §9.89. `reabierta`: se ajustó después de
   *  aprobarla y volvió a «Por revisar». */
  resultado: ResultadoDeLaRevision | 'revisada' | 'reabierta';
  nota: string | null;
  por: string | null;
  en: string;
}

/** Un pago de cabaña, o una parte de él, con su medio. */
export interface ParteDelPago {
  medio: MedioDePago;
  monto: number;
}

/** El problema de esas partes para ese pago; nulo si están bien. */
export const problemaDeLasPartes = (
  partes: ParteDelPago[],
  monto: number,
): string | null => {
  if (new Set(partes.map((p) => p.medio)).size !== partes.length)
    return 'Cada medio de pago va una sola vez';
  const suma = partes.reduce((s, p) => s + p.monto, 0);
  return suma === monto
    ? null
    : `Las partes suman $${suma.toLocaleString('es-CL')} y el pago es de $${monto.toLocaleString('es-CL')}`;
};

/** Si dicen lo mismo, sin importar el orden. */
export const mismasPartes = (
  a: { medio: string | null; monto: number }[],
  b: { medio: string | null; monto: number }[],
) => {
  const clave = (ps: typeof a) =>
    ps
      .map((p) => `${p.medio}:${p.monto}`)
      .sort()
      .join();
  return clave(a) === clave(b);
};

/** El medio principal: el de la parte más grande. */
export const medioPrincipal = (partes: ParteDelPago[]): MedioDePago =>
  partes.reduce((a, b) => (b.monto > a.monto ? b : a)).medio;
