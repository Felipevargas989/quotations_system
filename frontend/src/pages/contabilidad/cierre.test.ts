import { describe, expect, it } from "vitest";
import {
  avisoDeDistintos,
  haceCuanto,
  loQueHizo,
  mesYAnio,
  mesesDelAnio,
} from "./cierre";

describe("cierre y apertura por mes", () => {
  it("nombra los meses", () => {
    expect(mesYAnio("2026-03")).toBe("Marzo de 2026");
    const meses = mesesDelAnio("2026");
    expect([meses.length, meses[0], meses[11]]).toEqual([
      12,
      "2026-01",
      "2026-12",
    ]);
  });

  it("dice qué se hizo y hace cuánto", () => {
    const h = {
      id: 1,
      mes: "2026-03",
      cerro: true,
      por: "a@b.cl",
      en: "2026-04-01T02:00:00Z",
    };
    expect(loQueHizo(h)).toBe("Cerró el mes de marzo de 2026");
    expect(loQueHizo({ ...h, cerro: false })).toBe(
      "Abrió el mes de marzo de 2026",
    );
    // A las 2:00 UTC en Chile sigue siendo el 31.
    const a = (iso: string) => haceCuanto(h.en, new Date(iso));
    expect(a("2026-04-01T02:00:30Z")).toBe("hace unos segundos (31/03/2026)");
    expect(a("2026-04-01T02:01:00Z")).toBe("hace 1 minuto (31/03/2026)");
    expect(a("2026-04-01T05:00:00Z")).toBe("hace 3 horas (31/03/2026)");
    expect(a("2026-04-09T02:00:00Z")).toBe("hace 8 días (31/03/2026)");
  });

  it("avisa solo lo distinto de un mes que sigue cerrado", () => {
    const c = {
      cerrados: ["2026-03"],
      historial: [],
      distintos: [
        { mes: "2026-02", cuantos: 4 },
        { mes: "2026-03", cuantos: 1 },
      ],
    };
    expect(avisoDeDistintos(c)).toContain("1 asiento de marzo de 2026.");
    expect(avisoDeDistintos({ ...c, cerrados: [] })).toBeNull();
  });
});
