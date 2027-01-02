import { describe, expect, it } from "vitest";
import { armarBalance8, balance8EnExcel } from "./balance8";

const cuenta = (clase: string, debe: number, haber: number) => ({
  codigo: clase,
  nombre: clase,
  clase,
  debe,
  haber,
});
// Se vende 100 más 19 de IVA y se cobra; se gastan 40, que se deben.
const mes = [
  cuenta("activo", 119, 0),
  cuenta("pasivo", 0, 59),
  cuenta("resultado", 40, 100),
];

describe("el balance de 8 columnas", () => {
  it("pone cada saldo en inventario o en resultado, nunca en los dos", () => {
    const { filas } = armarBalance8(mes);
    expect(filas[0].valores).toEqual([119, 0, 119, 0, 119, 0, 0, 0]);
    expect(filas[1].valores).toEqual([0, 59, 0, 59, 0, 59, 0, 0]);
    expect(filas[2].valores).toEqual([40, 100, 0, 60, 0, 0, 0, 60]);
  });

  it("con ganancia, el resultado cuadra los cuatro pares", () => {
    const b = armarBalance8(mes);
    expect(b.ganancia).toBe(60);
    expect(b.total).toEqual([159, 159, 119, 119, 119, 119, 60, 60]);
    expect(b.cuadra).toBe(true);
  });

  it("con pérdida, también", () => {
    const b = armarBalance8([
      cuenta("activo", 0, 30),
      cuenta("resultado", 30, 0),
    ]);
    expect(b.ganancia).toBe(-30);
    expect(b.total.slice(4)).toEqual([30, 30, 30, 30]);
    expect(balance8EnExcel(b)[5][1]).toBe("Pérdida del período");
  });

  it("avisa si los asientos no cuadran", () => {
    expect(armarBalance8([cuenta("activo", 10, 0)]).cuadra).toBe(false);
  });
});
