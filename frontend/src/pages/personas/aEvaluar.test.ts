import { describe, expect, it } from "vitest";
import type { Asignacion } from "../../types/people.types";
import { aEvaluar } from "./aEvaluar";

const fila = (p: Partial<Asignacion>) => p as Asignacion;

describe("aEvaluar — en los eventos solo se evalúa al freelance (05-12-2026)", () => {
  it("la planta no aparece; el freelance sí, una vez aunque tenga dos días", () => {
    const staff = [
      fila({
        person_id: 1,
        kind: "freelance",
        people: { name: "Camila Alvarez" } as never,
      }),
      fila({
        person_id: 1,
        kind: "freelance",
        people: { name: "Camila Alvarez" } as never,
      }),
      fila({
        person_id: 2,
        kind: "planta",
        people: { name: "Juan Planta" } as never,
      }),
    ];
    expect(aEvaluar(staff)).toEqual([[1, "Camila Alvarez"]]);
  });
  it("la silla vacía no se evalúa", () => {
    expect(aEvaluar([fila({ person_id: null, kind: "freelance" })])).toEqual(
      [],
    );
  });
  it("quien fue freelance un día y planta otro se evalúa", () => {
    const staff = [
      fila({ person_id: 3, kind: "planta", people: { name: "Rosa" } as never }),
      fila({
        person_id: 3,
        kind: "freelance",
        people: { name: "Rosa" } as never,
      }),
    ];
    expect(aEvaluar(staff)).toEqual([[3, "Rosa"]]);
  });
  it("solo planta: nadie que evaluar", () => {
    expect(aEvaluar([fila({ person_id: 2, kind: "planta" })])).toEqual([]);
  });
});
