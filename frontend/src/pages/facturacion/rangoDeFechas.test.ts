// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { delMes, guardarRango, rangoGuardado } from "./rangoDeFechas";

describe("Las fechas se recuerdan por usuario (§9.69)", () => {
  beforeEach(() => localStorage.clear());

  it("el mes de una fecha, con febrero bisiesto", () => {
    expect(delMes("2026-12-09")).toEqual({
      desde: "2026-12-01",
      hasta: "2026-12-31",
    });
    expect(delMes("2028-02-10").hasta).toBe("2028-02-29");
  });

  it("sin nada guardado, el mes en curso", () => {
    expect(rangoGuardado("u1", "2026-12-09")).toEqual({
      desde: "2026-12-01",
      hasta: "2026-12-31",
    });
  });

  it("las fechas escritas quedan y no pasan a otro usuario", () => {
    guardarRango(
      "u1",
      { desde: "2026-10-05", hasta: "2026-11-20" },
      "2026-12-09",
    );
    expect(rangoGuardado("u1", "2027-03-05")).toEqual({
      desde: "2026-10-05",
      hasta: "2026-11-20",
    });
    expect(rangoGuardado("u2", "2026-12-09").desde).toBe("2026-12-01");
  });

  it("volver al mes en curso lo olvida: el mes sigue al calendario", () => {
    guardarRango(
      "u1",
      { desde: "2026-10-05", hasta: "2026-11-20" },
      "2026-12-09",
    );
    guardarRango(
      "u1",
      { desde: "2026-12-01", hasta: "2026-12-31" },
      "2026-12-09",
    );
    expect(rangoGuardado("u1", "2027-01-15").desde).toBe("2027-01-01");
  });

  it("lo roto vuelve al mes en curso", () => {
    localStorage.setItem("eventia_facturacion_rango:u1", "{nada");
    expect(rangoGuardado("u1", "2026-12-09").desde).toBe("2026-12-01");
  });
});
