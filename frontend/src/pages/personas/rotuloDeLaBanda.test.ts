import { describe, it, expect } from "vitest";
import {
  detalleDeLaBanda,
  fechasDelEvento,
  personasDelEvento,
} from "./rotuloDeLaBanda";
import { barraDelEvento } from "./barraDelEvento";
import { colorDelEvento } from "./coloresDeEvento";

/** EL NOMBRE SIN FECHA Y CON PERSONAS (Felipe, 04-12-2026: «sí, quita la
 *  fecha y suma las personas»). */
describe("rótulo de la banda de un evento", () => {
  const sagrado = {
    numero: 771,
    cliente: "Fundación educacional Sagrado Corazón de Jesús",
    personas: 120,
    ninos: 0,
    inicio: "2026-12-01",
    termino: "2026-12-01",
  };

  it("sin niños: «120 pers.» y sin la fecha", () => {
    expect(detalleDeLaBanda(sagrado)).toBe(
      "Fundación educacional Sagrado Corazón de Jesús · 120 pers.",
    );
  });
  it("con niños: «443 pers. (120 niños)»", () => {
    expect(personasDelEvento({ personas: 443, ninos: 120 })).toBe(
      "443 pers. (120 niños)",
    );
  });
  it("sin personas no inventa un «0 pers.»", () => {
    expect(detalleDeLaBanda({ ...sagrado, personas: 0 })).toBe(
      "Fundación educacional Sagrado Corazón de Jesús",
    );
  });
  it("la fecha queda para el globo: un día o del inicio al término", () => {
    expect(fechasDelEvento(sagrado)).toBe("mar 1 dic");
    expect(
      fechasDelEvento({ inicio: "2026-11-04", termino: "2026-11-08" }),
    ).toBe("mié 4 nov al dom 8 nov");
  });
  it("la banda lleva número, detalle con personas y la fecha en el globo", () => {
    const b = barraDelEvento(
      {
        quotationId: "q-771",
        evento:
          "#771 · Fundación educacional Sagrado Corazón de Jesús · mar 1 dic",
        diasDelEvento: new Set(["2026-12-01"]),
      },
      colorDelEvento(0),
      true,
      { ...sagrado, personas: 443, ninos: 120 },
    );
    expect(b?.numero).toBe("#771");
    expect(b?.detalle).toBe(
      "Fundación educacional Sagrado Corazón de Jesús · 443 pers. (120 niños)",
    );
    expect(b?.detalle).not.toMatch(/dic/);
    expect(b?.globo).toBe("mar 1 dic");
  });
});
