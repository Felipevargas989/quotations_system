import { describe, expect, it } from "vitest";
import { esDiaLibre } from "./diaLibre";
import { esDiaExtra } from "../pages/personas/PreguntaDiaExtra";
import type { Persona } from "../types/people.types";

// Gemela de api-rest/src/people/tests/dia-libre.spec.ts (doc 10 §24).
const scarlette = {
  days_off: [4, 5, 6],
  turno_rotativo: {
    trabaja: 4,
    descansa: 4,
    desde: "2026-12-09",
    hasta: "2027-02-28",
  },
};

describe("esDiaLibre — el turno rotativo en la pantalla", () => {
  it("dentro del turno manda el ciclo", () => {
    expect(esDiaLibre(scarlette, "2026-12-10")).toBe(false); // jueves, trabaja
    expect(esDiaLibre(scarlette, "2026-12-13")).toBe(true); // domingo, descansa
    expect(esDiaLibre(scarlette, "2026-12-17")).toBe(false);
  });
  it("fuera del turno, los días fijos", () => {
    expect(esDiaLibre(scarlette, "2026-12-05")).toBe(true);
    expect(esDiaLibre(scarlette, "2026-12-06")).toBe(false);
    expect(esDiaLibre(scarlette, "2027-03-04")).toBe(true);
  });
  it("la pregunta del día extra sale en su descanso del turno", () => {
    const p = {
      ...scarlette,
      default_kind: "planta",
      default_role_id: 32,
    } as unknown as Persona;
    expect(esDiaExtra(p, "2026-12-13", 32)).toBe(true);
    expect(esDiaExtra(p, "2026-12-10", 32)).toBe(false);
  });
});
