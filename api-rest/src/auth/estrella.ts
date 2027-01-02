import type { TiposQueTrabaja } from './permisos';

// «COTIZACIONES CON ESTRELLA» (doc 22 §16, 02-01-2027): las de alto valor,
// con el monto de Mi empresa. Apagado para un cargo, no las ve ni las cambia.

export type EstrellaApagada = {
  desde: number;
  /** Con Post-Venta, las ya vendidas las sigue viendo: son su evento. */
  veLasVendidas: boolean;
};

/** Lo justo de una cotización para saber si lleva estrella. */
export type ParaLaEstrella = {
  request_type?: string | null;
  quotation_status?: string | null;
  total_amount?: number | string | null;
};

const VENDIDAS = ['aceptada', 'realizada'];

/** ¿Lleva estrella? La misma cuenta del tablero. */
export const llevaEstrella = (
  desde: number | null | undefined,
  q: ParaLaEstrella,
): boolean =>
  !!desde &&
  q.request_type !== 'requerimiento' &&
  Number(q.total_amount ?? 0) >= desde;

/** ¿La estrella apagada le esconde esta cotización? */
export const laEscondeLaEstrella = (
  tipos: TiposQueTrabaja,
  q: ParaLaEstrella,
): boolean => {
  const e = tipos?.estrella;
  if (!e || !llevaEstrella(e.desde, q)) return false;
  return !(e.veLasVendidas && VENDIDAS.includes(q.quotation_status ?? ''));
};

/** Los tipos del cargo, con la estrella apagada encima. Quien trabaja todos
 *  los tipos los sigue trabajando todos. */
export const conLaEstrellaApagada = (
  tipos: TiposQueTrabaja,
  estrella: EstrellaApagada | null,
): TiposQueTrabaja =>
  estrella
    ? {
        ...(tipos ?? {
          prendidos: new Set<string>(),
          conocidos: new Set<string>(),
          sinTipo: true,
        }),
        estrella,
      }
    : tipos;
