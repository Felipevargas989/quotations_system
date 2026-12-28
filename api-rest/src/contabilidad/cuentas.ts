import {
  DIAS_DE_COBRO,
  mesDePago,
  sumarDias,
  type EntradaDelForecast,
} from './forecast';

// LO POR COBRAR Y LO POR PAGAR, por nombre (doc 29 §3.2). Lo por cobrar sale
// de los eventos ya hechos; lo por pagar, de los libros.

export type CuentasDeHoy = {
  porCobrar: {
    id: string;
    numero: number;
    cliente: string;
    monto: number;
    /** 30 días después del último día del evento. */
    vence: string;
    /** Nulo cuando el evento es más antiguo que la lista de facturación. */
    factura: 'pendiente' | 'parcial' | 'facturado' | null;
  }[];
  /** `mes` vacío: sin fecha, no entra a la caja. */
  porPagar: { clave: string; nombre: string; monto: number; mes: string }[];
  /** Lo que se debe sin factura, fuera de la caja. */
  provisiones: { nombre: string; monto: number }[];
};

export function cuentasDeHoy(
  e: EntradaDelForecast,
  /** Desde qué fecha de evento se sabe lo que falta por facturar. */
  facturaDesde: string,
): CuentasDeHoy {
  const factura = (v: EntradaDelForecast['eventos'][number]) => {
    if (v.fecha < facturaDesde) return null;
    if (v.porFacturar < 1000) return 'facturado' as const;
    return v.porFacturar >= v.porCobrar
      ? ('pendiente' as const)
      : ('parcial' as const);
  };
  const deMayorAMenor = <T extends { monto: number }>(filas: T[]) =>
    filas.sort((a, b) => b.monto - a.monto);
  return {
    porCobrar: deMayorAMenor(
      e.eventos
        .filter((v) => v.hasta < e.hoy && Math.round(v.porCobrar) > 0)
        .map((v) => ({
          id: v.id,
          numero: v.numero,
          cliente: v.cliente,
          monto: Math.round(v.porCobrar),
          vence: sumarDias(v.hasta, DIAS_DE_COBRO),
          factura: factura(v),
        })),
    ),
    porPagar: deMayorAMenor(
      e.libros.deudas.map((d) => ({
        clave: d.clave,
        nombre: d.nombre,
        monto: Math.round(d.monto),
        mes: mesDePago(d.clave, e),
      })),
    ),
    provisiones: (e.reglas.provisiones ?? []).flatMap((p) => {
      const monto = -Math.round(
        e.libros.meses
          .filter((m) => m.codigo === p.cuenta)
          .reduce((s, m) => s + Number(m.saldo), 0),
      );
      return monto > 0 ? [{ nombre: p.nombre, monto }] : [];
    }),
  };
}
