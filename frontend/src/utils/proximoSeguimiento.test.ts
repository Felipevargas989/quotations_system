import { describe, expect, it } from "vitest";
import { proximoSeguimiento } from "./proximoSeguimiento";

describe("el próximo seguimiento sin anotar", () => {
  const desde = ["2026-12-16T15:00:00Z"];
  it.each([
    ["lejos, a la semana", "2027-05-01", "2026-12-23"],
    ["en 3 semanas, a los 5 días", "2027-01-06", "2026-12-21"],
    ["en 10 días, a los 3", "2026-12-26", "2026-12-19"],
    ["encima, dos días antes", "2026-12-19", "2026-12-17"],
    ["mañana, ya no alcanza", "2026-12-17", null],
    ["ya pasó", "2026-12-01", null],
  ])("%s", (_que, evento, fecha) =>
    expect(proximoSeguimiento(evento, desde)).toBe(fecha),
  );
  it("cuenta desde lo último, en hora de Chile", () =>
    expect(
      proximoSeguimiento("2027-05-01", [
        ...desde,
        "2026-12-18T01:00:00Z",
        null,
      ]),
    ).toBe("2026-12-24"));
});
