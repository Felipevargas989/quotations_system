import { describe, expect, it } from "vitest";
import { proyectarCaja, type MesParaProyectar } from "./cajaProyectada";

const hoy = new Date(2026, 11, 19); // 19-12-2026
const mes = (
  monthKey: string,
  o: Partial<MesParaProyectar> = {},
): MesParaProyectar => ({
  monthKey,
  cobrado: 0,
  porCobrar: 0,
  costoProveedores: 0,
  costoPersonal: 0,
  pagadoProveedores: 0,
  pagadoPersonal: 0,
  ...o,
});

describe("Caja proyectada", () => {
  const [nov, dic, ene] = proyectarCaja(
    [
      mes("2026-10", { cobrado: 100, porCobrar: 10, pagadoProveedores: 30 }),
      mes("2026-11", {
        cobrado: 50,
        porCobrar: 40,
        costoProveedores: 30,
        pagadoProveedores: 20,
        costoPersonal: 5,
        pagadoPersonal: 8,
      }),
      mes("2027-0", { porCobrar: 60, costoProveedores: 15, costoPersonal: 5 }),
    ],
    hoy,
  );

  it("un mes pasado es solo lo real y no entra al acumulado", () => {
    expect(nov.tiempo).toBe("pasado");
    expect(nov.flujo).toBe(70);
    expect(nov.acumulado).toBeNull();
  });

  it("el mes actual suma lo vencido de antes y resta lo que falta pagar", () => {
    expect(dic.vencidoArrastrado).toBe(10);
    // falta pagar: proveedores 30−20 = 10; personal ya pagó de más → 0
    expect(dic.porPagar).toBe(10);
    expect(dic.flujo).toBe(50 + 40 + 10 - 20 - 8 - 10);
    expect(dic.acumulado).toBe(dic.flujo);
  });

  it("un mes futuro entra lo que vence y sale el costo de sus eventos", () => {
    expect(ene.porPagar).toBe(20);
    expect(ene.flujo).toBe(40);
    expect(ene.acumulado).toBe(dic.flujo + 40);
  });
});
