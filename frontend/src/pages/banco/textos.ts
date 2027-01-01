import type { Cruce, FacturaPorPagar } from "../../services/banco.service";

export const pesos = (n: number): string =>
  `${n < 0 ? "−" : ""}$${Math.abs(Math.round(n)).toLocaleString("es-CL")}`;

/** «+» lo que entra, «−» lo que sale. */
export const conSigno = (n: number): string => (n > 0 ? "+" : "") + pesos(n);

/** «2026-12-30» → «30-12». */
export const diaYMes = (iso: string): string =>
  `${iso.slice(8, 10)}-${iso.slice(5, 7)}`;

/** «2026-12» y cuántos meses correrse. */
export const moverMes = (mes: string, n: number): string => {
  const [a, m] = mes.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1 + n, 1)).toISOString().slice(0, 7);
};

/** «2026-12» → «diciembre de 2026». */
export const nombreDelMes = (mes: string): string =>
  new Intl.DateTimeFormat("es-CL", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${mes}-15T12:00:00Z`));

const CLASES: Record<string, string> = {
  sin_factura: "Gasto sin factura",
  persona: "Pago a una persona",
  cliente: "Abono de un cliente",
  retiro: "Retiro",
  traspaso: "Traspaso entre nuestros bancos",
  diferencia: "Diferencia de pago",
  otro: "Otro",
};

/** Con qué quedó cruzado, en una línea. */
export const textoDelCruce = (c: Cruce): string =>
  c.clase === "factura"
    ? `${c.proveedor ?? "Proveedor"} · factura ${c.folio ?? ""}`.trim()
    : [CLASES[c.clase] ?? c.clase, c.detalle].filter(Boolean).join(" · ");

const UN_DIA = 86_400_000;
export const diasDesde = (iso: string, hoy: string): number =>
  Math.max(0, Math.round((Date.parse(hoy) - Date.parse(iso)) / UN_DIA));

export type DeudaDeProveedor = {
  rut: string;
  proveedor: string;
  total: number;
  /** Los días de la más antigua. */
  dias: number;
  facturas: FacturaPorPagar[];
};

/** Lo que se le debe a cada uno, de mayor a menor. */
export function porProveedor(
  facturas: readonly FacturaPorPagar[],
  hoy: string,
): DeudaDeProveedor[] {
  const suyas = new Map<string, DeudaDeProveedor>();
  for (const f of facturas) {
    const d = suyas.get(f.rut) ?? {
      rut: f.rut,
      proveedor: f.proveedor,
      total: 0,
      dias: 0,
      facturas: [],
    };
    d.total += f.saldo;
    d.dias = Math.max(d.dias, diasDesde(f.fecha, hoy));
    d.facturas.push(f);
    suyas.set(f.rut, d);
  }
  return [...suyas.values()].sort((a, b) => b.total - a.total);
}

/** Cuánto se debe según hace cuánto se emitió. */
export function porAntiguedad(
  facturas: readonly FacturaPorPagar[],
  hoy: string,
) {
  const suma = (desde: number, hasta: number) => {
    const de = facturas.filter((f) => {
      const d = diasDesde(f.fecha, hoy);
      return d >= desde && d <= hasta;
    });
    return { n: de.length, monto: de.reduce((s, f) => s + f.saldo, 0) };
  };
  return {
    total: suma(0, Infinity),
    hasta30: suma(0, 30),
    hasta90: suma(31, 90),
    masDe90: suma(91, Infinity),
  };
}

/** Sin tildes ni mayúsculas, para buscar. */
const llano = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

/** Las que calzan con lo buscado; sin buscar, las de monto más parecido. */
export function buscarFacturas(
  facturas: readonly FacturaPorPagar[],
  texto: string,
  monto: number,
  cuantas = 6,
): FacturaPorPagar[] {
  const t = llano(texto.trim());
  const numero = t.replace(/[$.\s]/g, "");
  return facturas
    .filter(
      (f) =>
        !t ||
        llano(f.proveedor).includes(t) ||
        (/^\d+$/.test(numero) &&
          (String(f.folio).includes(numero) || String(f.saldo) === numero)),
    )
    .sort((a, b) => Math.abs(a.saldo - monto) - Math.abs(b.saldo - monto))
    .slice(0, cuantas);
}
