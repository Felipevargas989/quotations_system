import { describe, expect, it } from "vitest";
import type { MesDeImpuestos } from "../../services/impuestos.service";
import { lineasDelMes } from "./lineas";

const mes = (x: Partial<MesDeImpuestos>): MesDeImpuestos => ({
  mes: "2026-12",
  estado: "por_declarar",
  vence: "2027-01-20",
  debito: 1000,
  compras: 600,
  saldoAnterior: 100,
  iva: 300,
  saldoSiguiente: 0,
  anticipoAnterior: 0,
  anticipoDelMes: 50,
  anticipoUsado: 50,
  anticipoSiguiente: 0,
  base: 5000,
  tasa: 0.00125,
  ppm: 6,
  honorarios: 20,
  sueldos: 4,
  sueldosConfirmados: true,
  total: 280,
  declarado: null,
  pagado: null,
  saldoSinUsar: 0,
  siSeCorrige: null,
  registroAl: null,
  documentos: {
    ventas: [
      { tipo: 33, n: 2, neto: 0, exento: 0, iva: 1100 },
      { tipo: 61, n: 1, neto: 0, exento: 0, iva: 100 },
    ],
    compras: [],
    sinAceptar: [],
    anticipos: [],
    honorarios: [],
  },
  ...x,
});
const suma = (m: MesDeImpuestos) =>
  lineasDelMes(m).reduce((s, l) => s + l.monto, 0);

describe("las líneas del F29", () => {
  it("suman el total a pagar", () => {
    expect(suma(mes({}))).toBe(280);
  });
  it("con saldo a favor también suman el total", () => {
    const m = mes({
      debito: 500,
      iva: 0,
      saldoSiguiente: 200,
      anticipoUsado: 0,
      anticipoSiguiente: 50,
      total: 30,
    });
    expect(suma(m)).toBe(30);
  });
  it("las notas de crédito restan y se nombran en singular", () => {
    expect(lineasDelMes(mes({}))[0].detalle).toEqual([
      { texto: "2 facturas", monto: 1100 },
      { texto: "1 nota de crédito", monto: -100 },
    ]);
  });
  it("muestra la tasa como el SII", () => {
    const ppm = lineasDelMes(mes({})).find((l) => l.clave === "ppm");
    expect(ppm?.nota).toBe("0,125% de $5.000");
  });
});
