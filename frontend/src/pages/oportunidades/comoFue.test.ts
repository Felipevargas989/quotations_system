import { describe, expect, it } from "vitest";
import type { OferenteDelActa } from "../../services/aprendizajes.service";
import { ACTA_GANADA } from "./actaDePrueba";
import { enOrdenDelActa, lugarDe, resultadoDe } from "./comoFue";

// CÓMO FUE LA LICITACIÓN (decisión 165, 14-12): el orden, el lugar de cada
// uno y el resultado en una frase.

const LINEA = ACTA_GANADA.lineas[0];
const con = (cambios: Record<string, Partial<OferenteDelActa>>) => ({
  ...LINEA,
  oferentes: LINEA.oferentes.map((o) => ({
    ...o,
    ...(cambios[o.nombre.split(" ")[0]] ?? {}),
  })),
});

describe("Cómo fue la licitación", () => {
  it("primero la ganadora, después por puntaje y al final la que quedó fuera", () => {
    const orden = enOrdenDelActa(LINEA);
    expect(orden.map((o) => lugarDe(LINEA, o))).toEqual([
      "Ganó",
      "2° lugar",
      "3° lugar",
      "Fuera",
    ]);
    expect(orden[0].es_tuya).toBe(true);
  });

  it("ganaste: por cuánto y cuánto más barata fue la oferta que la segunda", () => {
    expect(resultadoDe(LINEA)).toEqual({
      titulo: "Ganaste por 0,1 puntos",
      detalle: "Ofertaste $57.600 menos que Basilic Banquetería",
      ganasteTu: true,
    });
  });

  it("perdiste: contra la ganadora, no contra la segunda", () => {
    const perdida = con({
      Valle: { estado: "evaluada", total: 90.5 },
      BPM: { estado: "gano", total: 100 },
    });
    expect(resultadoDe(perdida)).toEqual({
      titulo: "Perdiste por 9,5 puntos; ganó BPM Eventos SpA",
      detalle: "Ofertó $390.001 menos que tú",
      ganasteTu: false,
    });
  });

  it("fuera de bases, sin adjudicada y con varias ganadoras", () => {
    const fuera = con({
      Valle: { estado: "fuera", total: null },
      Basilic: { estado: "gano" },
    });
    expect(resultadoDe(fuera).titulo).toBe(
      "Quedaste fuera de bases; ganó Basilic Banquetería",
    );
    expect(resultadoDe(con({ Valle: { estado: "evaluada" } })).titulo).toBe(
      "El acta no muestra a quién se adjudicó",
    );
    const dos = resultadoDe(con({ Basilic: { estado: "gano" } }));
    expect(dos).toEqual({ titulo: "Ganaste", detalle: null, ganasteTu: true });
  });

  it("sin puntaje en el acta no se inventa un lugar ni una diferencia", () => {
    const sin = con({ Basilic: { total: null }, BPM: { total: null } });
    const basilic = sin.oferentes.find((o) => o.nombre.startsWith("Basilic"));
    expect(basilic && lugarDe(sin, basilic)).toBe("No ganó");
    expect(resultadoDe(sin).titulo).toBe("Ganaste");
  });
});
