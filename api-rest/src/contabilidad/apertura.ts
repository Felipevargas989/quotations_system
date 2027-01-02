// EL ASIENTO DE APERTURA Y EL PLAN DE CUENTAS (doc 29 §3.9 y §3.10).

export type Apertura = {
  anio: number;
  /** La propuesta de ahora: los saldos del 31 de diciembre. */
  lineas: {
    codigo: string;
    cuenta: string;
    /** Por qué una cuenta sale en más de una línea. */
    detalle: string;
    debe: number;
    haber: number;
  }[];
  /** Los doce meses del año anterior están cerrados. */
  cerrado: boolean;
  /** `alDia` falso: los libros cambiaron después de guardarlo. */
  guardado: { asiento: string; en: string; alDia: boolean } | null;
};

/** Una cuenta del plan, como viene de Clay. */
export type CuentaDelPlan = {
  codigo: string;
  nombre: string;
  /** De 1 (Activo) a 4 (la cuenta que se usa). */
  nivel: number;
  clasificacion: string | null;
  puente: boolean;
  /** Cómo se llama en Eventia, si los libros la usan. */
  enEventia: string | null;
};

const ES_APERTURA = /^asiento de apertura para el año 20\d\d/i;

/** Sin el asiento de apertura de Clay: repite saldos que los libros de
 *  Eventia ya traen, y Eventia guarda el suyo. Cada asiento viene en una
 *  lista; el quinto dato es su título. */
export const sinAperturaDeClay = (asientos: unknown[]): unknown[] =>
  asientos.filter(
    (a) => !(Array.isArray(a) && ES_APERTURA.test(String(a[4] ?? '').trim())),
  );
