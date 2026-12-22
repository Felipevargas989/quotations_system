import { describe, expect, it } from "vitest";
import type { Mensaje } from "../../services/conversaciones.service";
import {
  cuandoCorto,
  diaEnPalabras,
  horasParaResponder,
  porDia,
  quienEscribio,
} from "./conversaciones";

// 21-12-2026, 01:30 en Chile (04:30 UTC): el día se cuenta en Chile.
const AHORA = new Date("2026-12-21T04:30:00Z");
const mensaje = (m: Partial<Mensaje>): Mensaje => ({
  id: 1,
  sentido: "entra",
  autor: "cliente",
  autor_nombre: null,
  texto: "Hola",
  adjuntos: [],
  estado: "recibido",
  error: null,
  enviado_en: "2026-12-21T04:00:00Z",
  ...m,
});

describe("la bandeja", () => {
  it("cuenta los días en hora de Chile", () => {
    expect(diaEnPalabras("2026-12-21T03:10:00Z", AHORA)).toBe("Hoy");
    expect(diaEnPalabras("2026-12-21T02:50:00Z", AHORA)).toBe("Ayer");
    expect(cuandoCorto("2026-12-21T04:05:00Z", AHORA)).toBe("01:05");
    expect(cuandoCorto(null, AHORA)).toBe("");
  });

  it("las 24 horas de Meta corren desde el último mensaje del cliente", () => {
    const hace = (h: number) =>
      new Date(AHORA.getTime() - h * 3_600_000).toISOString();
    expect(horasParaResponder(hace(1), AHORA.getTime())).toBe(23);
    expect(horasParaResponder(hace(23.5), AHORA.getTime())).toBe(1);
    expect(horasParaResponder(hace(24), AHORA.getTime())).toBe(0);
    expect(horasParaResponder(null, AHORA.getTime())).toBe(0);
  });

  it("dice quién escribió y separa por día", () => {
    expect(quienEscribio(mensaje({}), "Ana")).toBe("Ana");
    expect(quienEscribio(mensaje({ autor: "afuera" }), "Ana")).toBe(
      "Desde Meta",
    );
    expect(
      quienEscribio(mensaje({ autor: "persona", autor_nombre: "Luz" }), "Ana"),
    ).toBe("Luz");
    const grupos = porDia(
      [
        mensaje({ id: 1, enviado_en: "2026-12-20T15:00:00Z" }),
        mensaje({ id: 2 }),
        mensaje({ id: 3 }),
      ],
      AHORA,
    );
    expect(grupos.map((g) => [g.dia, g.mensajes.length])).toEqual([
      ["Ayer", 1],
      ["Hoy", 2],
    ]);
  });
});
