// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import type { DocumentoDeLaLista } from "../../services/documentosTributarios.service";
import {
  guardarRango,
  porMes,
  rangoDelAtajo,
  rangoGuardado,
  variosMeses,
} from "./rangoDeFechas";

describe("Los atajos de fechas (§9.69)", () => {
  it("este mes, mes pasado y los últimos 3 meses", () => {
    expect(rangoDelAtajo("mes", "2026-12-09")).toEqual({
      desde: "2026-12-01",
      hasta: "2026-12-31",
    });
    expect(rangoDelAtajo("mes_pasado", "2026-01-15")).toEqual({
      desde: "2025-12-01",
      hasta: "2025-12-31",
    });
    expect(rangoDelAtajo("tres_meses", "2026-02-10")).toEqual({
      desde: "2025-12-01",
      hasta: "2026-02-28",
    });
  });

  it("la temporada va del 01-09 al último de febrero", () => {
    expect(rangoDelAtajo("temporada", "2026-12-09")).toEqual({
      desde: "2026-09-01",
      hasta: "2027-02-28",
    });
    expect(rangoDelAtajo("temporada", "2028-01-20")).toEqual({
      desde: "2027-09-01",
      hasta: "2028-02-29",
    });
    // Entre marzo y agosto, la última que terminó.
    expect(rangoDelAtajo("temporada", "2026-05-01").desde).toBe("2025-09-01");
  });

  it("este año", () => {
    expect(rangoDelAtajo("anio", "2026-12-09")).toEqual({
      desde: "2026-01-01",
      hasta: "2026-12-31",
    });
  });
});

describe("El rango se recuerda por usuario (§9.69)", () => {
  beforeEach(() => localStorage.clear());

  it("sin nada guardado, este mes", () => {
    expect(rangoGuardado("u1", "2026-12-09")).toEqual({
      atajo: "mes",
      desde: "2026-12-01",
      hasta: "2026-12-31",
    });
  });

  it("el atajo sigue al calendario; las fechas elegidas quedan", () => {
    guardarRango("u1", {
      atajo: "mes_pasado",
      desde: "2026-11-01",
      hasta: "2026-11-30",
    });
    expect(rangoGuardado("u1", "2027-03-05").desde).toBe("2027-02-01");
    guardarRango("u2", {
      atajo: "elegir",
      desde: "2026-10-05",
      hasta: "2026-11-20",
    });
    expect(rangoGuardado("u2", "2027-03-05")).toEqual({
      atajo: "elegir",
      desde: "2026-10-05",
      hasta: "2026-11-20",
    });
    expect(rangoGuardado("u3", "2026-12-09").atajo).toBe("mes");
  });

  it("lo roto vuelve a este mes", () => {
    localStorage.setItem("eventia_facturacion_rango:u1", "{nada");
    expect(rangoGuardado("u1", "2026-12-09").atajo).toBe("mes");
  });
});

const doc = (
  id: number,
  fecha: string | null,
  total: number,
  estado = "emitido",
) =>
  ({
    id,
    fecha_emision: fecha,
    neto: Math.round(total / 1.19),
    iva: total - Math.round(total / 1.19),
    total,
    estado,
  }) as unknown as DocumentoDeLaLista;

describe("El subtotal por mes (§9.69)", () => {
  it("solo con más de un mes", () => {
    expect(variosMeses("2026-12-01", "2026-12-31")).toBe(false);
    expect(variosMeses("2026-11-01", "2026-12-31")).toBe(true);
  });

  it("agrupa del más nuevo al más viejo y suma por la fecha de cada uno", () => {
    const fac = doc(1, "2026-11-04", 119_000);
    const nc = doc(2, "2026-12-02", -119_000);
    const otra = doc(3, "2026-12-05", 238_000);
    const pc = doc(4, "2026-12-06", 50_000, "por_confirmar");
    const meses = porMes([otra, pc, fac], [fac, nc, otra, pc]);
    expect(meses.map((m) => m.mes)).toEqual(["2026-12", "2026-11"]);
    expect(meses[0].raices.map((d) => d.id)).toEqual([3, 4]);
    // La NC de diciembre suma en diciembre aunque se vea bajo noviembre;
    // lo por confirmar no suma.
    expect(meses[0].total).toBe(119_000);
    expect(meses[0].cantidad).toBe(2);
    expect(meses[1].total).toBe(119_000);
  });
});
