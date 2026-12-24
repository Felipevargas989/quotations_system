import { estadoEnElBanco, type PagoDeLaNomina } from './seleccion-del-banco';

/**
 * CUÁNDO SE PUEDE REABRIR UNA NÓMINA (doc 10 §29, 23-12-2026): solo si
 * nada de ella tocó el banco. Devuelve el motivo del no, o null.
 */
export const porQueNoSeReabre = (
  nomina: { tipo?: string | null; reabierta_at?: Date | string | null },
  pagos: readonly (PagoDeLaNomina & { paid_at?: Date | string | null })[],
): string | null => {
  if (nomina.reabierta_at) return 'Esta nómina ya se reabrió';
  if (nomina.tipo === 'anticipo') return 'Un anticipo no se reabre';
  const tocada = pagos.some(
    (p) =>
      p.jornada_paid ||
      p.propina_paid ||
      !!p.paid_at ||
      estadoEnElBanco(p) !== 'pendiente',
  );
  return tocada
    ? 'Hay personas pagadas o seleccionadas en el banco: esta nómina no se puede reabrir'
    : null;
};
