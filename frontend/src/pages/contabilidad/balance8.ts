import type { CuentaMovida } from "../../services/contabilidad.service";
import type { Celda } from "./libros";

// EL BALANCE DE 8 COLUMNAS, SIN DIBUJO (doc 29 §3.7), como el de Clay: lo que
// se movió en cada cuenta, su saldo, y si ese saldo es de inventario (activo
// o pasivo) o de resultado (pérdida o ganancia).

export const COLUMNAS = [
  { grupo: "Sumas", nombres: ["Débito", "Crédito"] },
  { grupo: "Saldos", nombres: ["Deudor", "Acreedor"] },
  { grupo: "Inventario", nombres: ["Activo", "Pasivo"] },
  { grupo: "Resultado", nombres: ["Pérdida", "Ganancia"] },
] as const;

export type FilaDel8 = {
  readonly codigo: string;
  readonly nombre: string;
  /** Las ocho, en el orden de `COLUMNAS`. */
  readonly valores: readonly number[];
};

const filaDe = (c: CuentaMovida): FilaDel8 => {
  const debe = Number(c.debe);
  const haber = Number(c.haber);
  const saldo = [Math.max(debe - haber, 0), Math.max(haber - debe, 0)];
  const nada = [0, 0];
  return {
    codigo: c.codigo,
    nombre: c.nombre,
    valores: [
      debe,
      haber,
      ...saldo,
      ...(c.clase === "resultado" ? [...nada, ...saldo] : [...saldo, ...nada]),
    ],
  };
};

/** Las cuentas, su suma, el resultado del período (lo que falta para que
 *  inventario y resultado cuadren) y el total, igual en cada par. */
export const armarBalance8 = (cuentas: readonly CuentaMovida[]) => {
  const filas = cuentas.map(filaDe);
  const sumas = Array.from({ length: 8 }, (_, i) =>
    filas.reduce((s, f) => s + f.valores[i], 0),
  );
  const ganancia = sumas[7] - sumas[6];
  const gana = Math.max(ganancia, 0);
  const pierde = Math.max(-ganancia, 0);
  const resultado = [0, 0, 0, 0, pierde, gana, gana, pierde];
  const total = sumas.map((x, i) => x + resultado[i]);
  const cuadra = [0, 2, 4, 6].every(
    (i) => Math.abs(total[i] - total[i + 1]) < 1,
  );
  return { filas, sumas, ganancia, resultado, total, cuadra };
};

export type ArmadoDel8 = ReturnType<typeof armarBalance8>;

export const nombreDelResultado = (ganancia: number): string =>
  ganancia < 0 ? "Pérdida del período" : "Ganancia del período";

export const balance8EnExcel = (b: ArmadoDel8): Celda[][] => [
  ["", "", ...COLUMNAS.flatMap((c) => [c.grupo, ""])],
  ["Código", "Cuenta", ...COLUMNAS.flatMap((c) => [...c.nombres])],
  ...b.filas.map((f) => [f.codigo, f.nombre, ...f.valores]),
  ["", "Sumas", ...b.sumas],
  ["", nombreDelResultado(b.ganancia), ...b.resultado],
  ["", "Total", ...b.total],
];
