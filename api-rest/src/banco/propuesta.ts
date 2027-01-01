// CON QUÉ CALZA UN PAGO (doc 29 §8.2). Función pura, sin base. Son las reglas
// 1, 2 y 8 del protocolo de conciliación. Solo propone cuando hay UN candidato:
// con dos, calla y decide la persona.

export type MovimientoPendiente = {
  id: number;
  banco: string;
  fecha: string;
  glosa: string;
  /** Positivo entra, negativo sale. */
  monto: number;
  contraparte_rut: string | null;
  en_espera: boolean;
  /** Lo que todavía no tiene con qué cruzarse. */
  falta: number;
  cruces: {
    grupo: string;
    clase: string;
    detalle: string;
    monto: number;
    folio: number | null;
    proveedor: string | null;
  }[];
};

export type FacturaPorPagar = {
  id: number;
  folio: number;
  tipo: number;
  rut: string;
  proveedor: string;
  fecha: string;
  total: number;
  saldo: number;
};

export type Propuesta = { facturas: FacturaPorPagar[]; por: string };

/** Una diferencia así de chica se cierra sola. */
export const DIFERENCIA_CHICA = 20;
/** Más facturas que estas no se combinan: sobran las casualidades. */
const MAX_PARA_COMBINAR = 12;
const UN_DIA = 86_400_000;

export const dias = (desde: string, hasta: string) =>
  Math.round((Date.parse(hasta) - Date.parse(desde)) / UN_DIA);

const RUT = /\b(\d{1,2}\.?\d{3}\.?\d{3})-([\dkK])(?![\dkK])/;

/** El RUT que dio el banco, o el que viene escrito en la glosa. */
export function rutDe(
  m: Pick<MovimientoPendiente, 'contraparte_rut' | 'glosa'>,
) {
  if (m.contraparte_rut) return m.contraparte_rut;
  const r = RUT.exec(m.glosa);
  return r ? `${r[1].replace(/\./g, '')}-${r[2].toUpperCase()}` : null;
}

/** Los RUT de las personas van bajo los 50 millones. */
export const esEmpresa = (rut: string) => parseInt(rut, 10) >= 50_000_000;

/** La factura puede llegar hasta 30 días después del pago. */
export const aTiempo = (f: FacturaPorPagar, pago: string, maxAntes: number) => {
  const d = dias(f.fecha, pago);
  return d >= -30 && d <= maxAntes;
};

/** Las combinaciones de dos o más facturas que suman justo (corta en dos). */
export function queSuman(facturas: FacturaPorPagar[], monto: number) {
  const halladas: FacturaPorPagar[][] = [];
  const buscar = (i: number, resta: number, van: FacturaPorPagar[]) => {
    if (halladas.length > 1) return;
    if (resta === 0) {
      if (van.length > 1) halladas.push(van);
      return;
    }
    for (let j = i; j < facturas.length; j++) {
      if (facturas[j].saldo <= resta)
        buscar(j + 1, resta - facturas[j].saldo, [...van, facturas[j]]);
    }
  };
  if (facturas.length <= MAX_PARA_COMBINAR) buscar(0, monto, []);
  return halladas;
}

export function proponer(
  m: MovimientoPendiente,
  porPagar: FacturaPorPagar[],
): Propuesta | null {
  if (m.monto > 0) return null;
  const cerca = (f: FacturaPorPagar) =>
    Math.abs(f.saldo - m.falta) <= DIFERENCIA_CHICA;

  const rut = rutDe(m);
  const suyas = rut
    ? porPagar.filter((f) => f.rut === rut && aTiempo(f, m.fecha, 180))
    : [];
  const iguales = suyas.filter((f) => f.saldo === m.falta);
  if (iguales.length === 1)
    return { facturas: iguales, por: 'Mismo proveedor y mismo monto.' };
  if (iguales.length > 1) return null;
  const combinadas = queSuman(suyas, m.falta);
  if (combinadas.length === 1)
    return {
      facturas: combinadas[0],
      por: 'Mismo proveedor, y estas facturas suman justo.',
    };
  if (combinadas.length > 1) return null;

  // A una persona con nombre y RUT no se le ofrece la factura de otro.
  const esOtro = (f: FacturaPorPagar) =>
    rut !== null && !esEmpresa(rut) && f.rut !== rut;
  const porMonto = porPagar.filter(
    (f) => cerca(f) && aTiempo(f, m.fecha, 60) && !esOtro(f),
  );
  if (porMonto.length === 1) {
    const [f] = porMonto;
    const resta = Math.abs(f.saldo - m.falta);
    return {
      facturas: porMonto,
      por:
        f.rut === rut
          ? `Mismo proveedor, con $${resta} de diferencia.`
          : `${resta ? `Casi el mismo monto ($${resta} de diferencia)` : 'Mismo monto'} y es la única. El banco no confirma el proveedor: revísalo.`,
    };
  }
  // Mismo proveedor y una sola factura, por otro monto: se ofrece a medias.
  if (!porMonto.length && suyas.length === 1)
    return {
      facturas: suyas,
      por: 'Mismo proveedor, pero por otro monto. Queda a medias.',
    };
  return null;
}
