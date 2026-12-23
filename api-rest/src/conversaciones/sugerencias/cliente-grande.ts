// EL CLIENTE GRANDE (doc 28 §31). Felipe, 23-12-2026: «no puede atender un
// cliente grande un chat automático». Grande es el monto de cotización grande
// de Mi empresa, pero en el chat todavía no hay monto: se traduce a personas
// con lo que de verdad pagaron las empresas.

export interface VentaPasada {
  total: number;
  personas: number;
}

/** Con menos ventas que estas, la cuenta no dice nada. */
const MINIMO_DE_VENTAS = 10;
/** Sin historia: lo que resultó en Valle del Sol, redondeado hacia abajo. */
const DE_FABRICA = 35;

/** Desde cuántas personas una empresa ya puede ser grande. Usa el gasto por
 *  persona que solo supera 1 de cada 4: ante la duda, lo ve una persona. */
export const grandeDesde = (
  umbral: number | null,
  ventas: VentaPasada[],
): number | null => {
  if (!umbral || umbral <= 0) return null;
  const porPersona = ventas
    .filter((v) => v.personas > 0 && v.total > 0)
    .map((v) => v.total / v.personas)
    .sort((a, b) => a - b);
  if (porPersona.length < MINIMO_DE_VENTAS) return DE_FABRICA;
  const alto = porPersona[Math.floor((porPersona.length - 1) * 0.75)];
  return Math.max(1, Math.ceil(umbral / alto));
};

/** Lo que leyó BelIA en el chat, revisado por el motor: si es grande, pasa
 *  aunque ella haya querido seguir. */
export const esClienteGrande = (
  desde: number | null,
  escrito: { es_empresa?: unknown; personas_evento?: unknown },
): boolean =>
  desde !== null &&
  escrito.es_empresa === true &&
  Number(escrito.personas_evento) >= desde;
