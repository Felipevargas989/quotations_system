import { describe, expect, it } from "vitest";
import {
  alrededorDe,
  armarColumnas,
  correr,
  lugaresDe,
  nombreDelPeriodo,
  periodosDeSiempre,
  rotuloDeRango,
  sumarMeses,
  valorDe,
} from "./periodos";

// De enero de 2026 a mayo de 2027, con diciembre en curso.
const HOY = "2026-12";
const MESES = Array.from({ length: 17 }, (_, i) => sumarMeses("2026-01", i));
const deSiempre = (nombre: string) => {
  const p = periodosDeSiempre(HOY).find((x) => x.nombre === nombre);
  if (!p) throw new Error(nombre);
  return { desde: p.desde, hasta: p.hasta };
};
const columnas = (
  p: { desde: string; hasta: string },
  ver: "mes" | "trimestre" | "anio",
) => armarColumnas(lugaresDe(MESES, p), MESES, HOY, ver);

describe("el período de Contabilidad", () => {
  it("los de siempre siguen el calendario, no un año escrito a mano", () => {
    expect(deSiempre("Este año")).toEqual({
      desde: "2026-01",
      hasta: "2026-12",
    });
    expect(deSiempre("Este trimestre").desde).toBe("2026-10");
    expect(
      periodosDeSiempre("2027-01").find((p) => p.nombre === "Este año")?.desde,
    ).toBe("2027-01");
    expect(alrededorDe(HOY)).toEqual({ desde: "2026-06", hasta: "2027-05" });
  });

  it("las flechas saltan un período completo y vuelven al mismo", () => {
    const anio = deSiempre("Este año");
    const otro = correr(MESES, anio, 1);
    expect(otro).toEqual({ desde: "2027-01", hasta: "2027-12" });
    expect(otro && nombreDelPeriodo(otro, HOY)).toBe("Año 2027");
    expect(otro && lugaresDe(MESES, otro)).toHaveLength(5);
    expect(otro && correr(MESES, otro, -1)).toEqual(anio);
  });

  it("sin meses para ese lado, la flecha no lleva a ninguna parte", () => {
    expect(correr(MESES, deSiempre("Este año"), -1)).toBeNull();
    expect(correr(MESES, { desde: "2027-05", hasta: "2027-05" }, 1)).toBeNull();
  });

  it("nombra lo que se eligió a mano", () => {
    expect(nombreDelPeriodo({ desde: "2026-07", hasta: "2026-09" }, HOY)).toBe(
      "Trimestre 3",
    );
    expect(nombreDelPeriodo({ desde: "2026-02", hasta: "2026-05" }, HOY)).toBe(
      "4 meses",
    );
    const mes = correr(MESES, deSiempre("Este mes"), -1);
    expect(mes && nombreDelPeriodo(mes, HOY)).toBe("Mes pasado");
    expect(rotuloDeRango("2026-01", "2026-12")).toBe("Ene a dic 26");
    expect(rotuloDeRango("2026-06", "2027-05")).toBe("Jun 26 a may 27");
  });
});

describe("ver por mes, trimestre o año", () => {
  it("un trimestre a medias dice qué meses trae", () => {
    const c = columnas(alrededorDe(HOY), "trimestre");
    expect(c.map((x) => x.nombre)).toEqual([
      "Jun 26",
      "T3 26",
      "T4 26",
      "T1 27",
      "Abr a may 27",
    ]);
    expect(c.map((x) => x.estado)).toEqual([
      "real",
      "real",
      "en curso",
      "forecast",
      "forecast",
    ]);
  });

  it("lo pasado con algo por cerrar queda por cerrar, no en curso", () => {
    const meses = ["2026-10", "2026-11", "2026-12", "2027-01"];
    const estados = (ver: "mes" | "trimestre") =>
      armarColumnas([0, 1, 2, 3], meses, "2027-01", ver, ["2026-12"]).map(
        (x) => x.estado,
      );
    expect(estados("mes")).toEqual(["real", "real", "por cerrar", "en curso"]);
    expect(estados("trimestre")).toEqual(["por cerrar", "en curso"]);
  });

  it("un año completo es su número; uno a medias, sus meses", () => {
    const todo = { desde: "2026-01", hasta: "2027-05" };
    expect(columnas(todo, "anio").map((x) => x.nombre)).toEqual([
      "2026",
      "Ene a may 27",
    ]);
  });

  it("lo que se mueve se suma; un saldo es el de la apertura o el cierre", () => {
    const saldos = [100, 130, 90];
    expect(valorDe(saldos, [0, 1, 2], "suma")).toBe(320);
    expect(valorDe(saldos, [0, 1, 2], "abre")).toBe(100);
    expect(valorDe(saldos, [0, 1, 2], "cierra")).toBe(90);
  });

  it("agrupar no cambia el total", () => {
    const valores = MESES.map((_, i) => i * 7 - 20);
    const total = (ver: "mes" | "trimestre" | "anio") =>
      columnas(alrededorDe(HOY), ver).reduce(
        (s, c) => s + valorDe(valores, c.indices, "suma"),
        0,
      );
    expect(total("trimestre")).toBe(total("mes"));
    expect(total("anio")).toBe(total("mes"));
  });
});
