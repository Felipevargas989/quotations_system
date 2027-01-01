import { describe, expect, it } from "vitest";
import {
  buscarFacturas,
  conSigno,
  porAntiguedad,
  porProveedor,
  textoDelCruce,
} from "./textos";

const f = (id: number, rut: string, saldo: number, fecha: string) => ({
  id,
  folio: 1000 + id,
  tipo: 33,
  rut,
  proveedor: rut === "1" ? "Carnes Ñuble" : "Ferretería",
  fecha,
  total: saldo,
  saldo,
});
const TRES = [
  f(1, "1", 5000, "2026-12-20"),
  f(2, "2", 9000, "2026-11-01"),
  f(3, "1", 7000, "2026-08-01"),
];

describe("las cuentas del banco", () => {
  it("junta la deuda de cada proveedor, con su factura más antigua", () => {
    const [uno, dos] = porProveedor(TRES, "2027-01-01");
    expect([uno.proveedor, uno.total, uno.dias]).toEqual([
      "Carnes Ñuble",
      12000,
      153,
    ]);
    expect(dos.total).toBe(9000);
  });
  it("reparte por antigüedad sin perder ninguna", () => {
    const a = porAntiguedad(TRES, "2027-01-01");
    expect([a.hasta30.n, a.hasta90.n, a.masDe90.n]).toEqual([1, 1, 1]);
    expect(a.total.monto).toBe(21000);
  });
  it("busca por nombre sin tildes, folio o monto", () => {
    expect(buscarFacturas(TRES, "nuble", 7000).map((x) => x.id)).toEqual([
      3, 1,
    ]);
    expect(buscarFacturas(TRES, "1002", 0).map((x) => x.id)).toEqual([2]);
    expect(buscarFacturas(TRES, "$5.000", 0).map((x) => x.id)).toEqual([1]);
  });
  it("dice con qué quedó cruzado", () => {
    const c = { grupo: "g", monto: 1, folio: null, proveedor: null };
    expect(textoDelCruce({ ...c, clase: "retiro", detalle: "" })).toBe(
      "Retiro",
    );
    expect(
      textoDelCruce({
        ...c,
        clase: "factura",
        detalle: "",
        folio: 12,
        proveedor: "Uno",
      }),
    ).toBe("Uno · factura 12");
    expect(conSigno(1500)).toBe("+$1.500");
    expect(conSigno(-1500)).toBe("−$1.500");
  });
});
