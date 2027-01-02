import type {
  AsientoCompleto,
  LibroDiario,
  LibroMayor,
} from "../../services/contabilidad.service";
import { rutDesdeNumero } from "../../utils/rut";

// EL LIBRO MAYOR Y EL LIBRO DIARIO, SIN DIBUJO (doc 29 §3.6): cómo se
// escribe cada dato y qué va en el Excel.

/** Cuántos asientos o movimientos por página. */
export const POR_PAGINA = 50;
/** Para descargar el período entero. */
export const TODO = 50_000;

const TIPOS: Record<string, string> = {
  issue: "Documento",
  match: "Pago",
  cash: "Efectivo",
  free: "Asiento libre",
  devengo: "Devengo",
  apertura: "Apertura",
};
export const nombreDelTipo = (tipo: string): string => TIPOS[tipo] ?? tipo;

export const fechaDelLibro = (iso: string): string =>
  iso.split("-").reverse().join("-");

export const montoDelLibro = (n: number): string =>
  n === 0 ? "" : Math.round(n).toLocaleString("es-CL");
export const saldoDelLibro = (n: number): string =>
  Math.round(n).toLocaleString("es-CL");

/** En los libros el RUT viene sin dígito verificador. */
export const rutDelLibro = (rut: string | null): string =>
  rut ? rutDesdeNumero(rut) : "";

/** Un asiento sin contraparte trae ahí su propio título: no se repite. */
export const contraparteDelLibro = (a: {
  readonly glosa: string;
  readonly contraparte: string | null;
}): string =>
  a.contraparte && !a.glosa.startsWith(a.contraparte) ? a.contraparte : "";

/** «51 a 100 de 1.204». */
export const queSeVe = (pagina: number, total: number): string => {
  const desde = pagina * POR_PAGINA + 1;
  const hasta = Math.min(total, desde + POR_PAGINA - 1);
  const n = (x: number) => x.toLocaleString("es-CL");
  return total ? `${n(desde)} a ${n(hasta)} de ${n(total)}` : "0";
};

export type Celda = string | number | null;

export const mayorEnExcel = (m: LibroMayor): Celda[][] => [
  [`${m.cuenta.codigo} ${m.cuenta.nombre}`],
  [
    "Fecha",
    "N° asiento",
    "Débito",
    "Crédito",
    "Saldo",
    "Documento",
    "Contraparte",
    "RUT",
    "Tipo",
  ],
  ["", "", null, null, m.anterior, "Saldo anterior"],
  ...m.filas.map((f) => [
    fechaDelLibro(f.fecha),
    f.numero,
    f.debe,
    f.haber,
    f.acumulado,
    f.glosa,
    contraparteDelLibro(f),
    rutDelLibro(f.rut),
    nombreDelTipo(f.tipo),
  ]),
  ["Total", null, m.debe, m.haber, m.cierre],
];

const lineasEnExcel = (a: AsientoCompleto): Celda[][] =>
  a.lineas.map((l) => [
    fechaDelLibro(a.fecha),
    a.numero,
    l.codigo,
    l.cuenta,
    l.debe,
    l.haber,
    a.glosa,
    contraparteDelLibro(a),
    rutDelLibro(a.rut),
    nombreDelTipo(a.tipo),
  ]);

export const diarioEnExcel = (d: LibroDiario): Celda[][] => [
  [
    "Fecha",
    "N° asiento",
    "Código",
    "Cuenta",
    "Débito",
    "Crédito",
    "Documento",
    "Contraparte",
    "RUT",
    "Tipo",
  ],
  ...d.asientos.flatMap(lineasEnExcel),
  ["Total", null, null, null, d.debe, d.haber],
];

export const descargarExcel = async (
  nombre: string,
  hoja: string,
  filas: Celda[][],
): Promise<void> => {
  const XLSX = await import("xlsx");
  const libro = XLSX.utils.book_new();
  const contenido = XLSX.utils.aoa_to_sheet(filas);
  contenido["!cols"] = filas[1]?.map((_, i) => ({
    wch: Math.min(
      45,
      Math.max(
        10,
        ...filas.slice(1, 500).map((f) => String(f[i] ?? "").length + 2),
      ),
    ),
  }));
  XLSX.utils.book_append_sheet(libro, contenido, hoja);
  XLSX.writeFile(libro, `${nombre}.xlsx`);
};
