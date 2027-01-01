import type { MesDeImpuestos, Resumen } from "../../services/impuestos.service";
import { diaYMes, pesos } from "../banco/textos";

// De dónde sale el F29 (doc 29 §9.2): cada línea con sus documentos.

const TIPOS: Record<number, [string, string]> = {
  33: ["factura", "facturas"],
  34: ["factura exenta", "facturas exentas"],
  39: ["boleta", "boletas"],
  41: ["boleta exenta", "boletas exentas"],
  56: ["nota de débito", "notas de débito"],
  61: ["nota de crédito", "notas de crédito"],
};
const cuantos = (r: Resumen) => {
  const [una, varias] = TIPOS[r.tipo] ?? ["documento", "documentos"];
  return `${r.n} ${r.n === 1 ? una : varias}`;
};
const porTipo = (filas: readonly Resumen[]) =>
  filas.map((r) => ({
    texto: cuantos(r),
    monto: r.tipo === 61 ? -r.iva : r.iva,
  }));

export type Linea = {
  clave: string;
  nombre: string;
  nota?: string;
  /** Con signo: lo que suma o resta al pago. */
  monto: number;
  detalle: { texto: string; monto: number }[];
};

const tasaEnTexto = (tasa: number) =>
  `${(tasa * 100).toLocaleString("es-CL", { maximumFractionDigits: 3 })}%`;

export function lineasDelMes(m: MesDeImpuestos): Linea[] {
  const d = m.documentos;
  return [
    {
      clave: "ventas",
      nombre: "IVA de las ventas",
      monto: m.debito,
      detalle: porTipo(d.ventas),
    },
    {
      clave: "compras",
      nombre: "IVA de las compras",
      monto: -m.compras,
      detalle: porTipo(d.compras).map((x) => ({ ...x, monto: -x.monto })),
    },
    {
      clave: "saldo",
      nombre: "Saldo a favor del mes anterior",
      nota: "Reajustado con la UTM",
      monto: -m.saldoAnterior,
      detalle: [],
    },
    ...(m.saldoSiguiente > 0
      ? [
          {
            clave: "pasa",
            nombre: "Queda a favor para el mes siguiente",
            monto: m.saldoSiguiente,
            detalle: [],
          },
        ]
      : []),
    {
      clave: "anticipo",
      nombre: "IVA ya pagado al comprar carne y harina",
      nota:
        m.anticipoSiguiente > 0
          ? `Quedan ${pesos(m.anticipoSiguiente)} para el mes siguiente`
          : undefined,
      monto: -m.anticipoUsado,
      detalle: [
        ...(m.anticipoAnterior
          ? [{ texto: "Venía del mes anterior", monto: -m.anticipoAnterior }]
          : []),
        ...d.anticipos.map((a) => ({
          texto: `${a.proveedor} · ${a.folio} · ${diaYMes(a.fecha)}`,
          monto: -a.monto,
        })),
      ],
    },
    {
      clave: "ppm",
      nombre: "Pago a cuenta de la renta (PPM)",
      nota:
        m.tasa === null
          ? "Falta la tasa: no hay un F29 anterior de donde sacarla"
          : `${tasaEnTexto(m.tasa)} de ${pesos(m.base)}`,
      monto: m.ppm,
      detalle: [],
    },
    {
      clave: "honorarios",
      nombre: "Retención de honorarios",
      monto: m.honorarios,
      detalle: d.honorarios
        .filter((h) => h.retencion > 0)
        .map((h) => ({
          texto: `${h.nombre} · boleta ${h.folio} · ${diaYMes(h.fecha)}`,
          monto: h.retencion,
        })),
    },
    {
      clave: "sueldos",
      nombre: "Impuesto de los sueldos",
      nota: m.sueldosConfirmados ? undefined : "Falta confirmarlo con Denisse",
      monto: m.sueldos,
      detalle: [],
    },
  ];
}
