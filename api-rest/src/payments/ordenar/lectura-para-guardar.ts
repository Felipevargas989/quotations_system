import type { ResultadoDeLectura } from '../comprobantes/leer-comprobante';
import type { LeidoDelComprobante } from '../plan-ordenado';

/**
 * Lo que se guarda de una lectura de BelIA: la caché de la varita y la del
 * simulador en seco (`scripts/simulador-varita`), con la misma regla.
 */
export function lecturaParaGuardar(
  r: ResultadoDeLectura,
): LeidoDelComprobante & {
  medio: string | null;
} {
  return {
    es_comprobante: r.propuesta !== null,
    monto: r.propuesta?.monto ?? null,
    fecha: r.propuesta?.fecha ?? null,
    medio: r.propuesta?.medio ?? null,
    operacion: r.operacion ?? '',
    hora: r.hora ?? null,
  };
}
