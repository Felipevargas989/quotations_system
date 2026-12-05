import { describe, expect, it } from "vitest";
import type { Asignacion } from "../../types/people.types";
import { aEvaluar } from "./aEvaluar";

const Q = "evento-413";
const fila = (p: Partial<Asignacion>) =>
  ({ quotation_id: Q, solo_propina: false, ...p }) as Asignacion;
const nombre = (n: string) => ({ name: n }) as never;

describe("aEvaluar — solo el freelance de ESTE evento (05-12-2026)", () => {
  it("la planta no aparece; el freelance sí, una vez aunque tenga dos días", () => {
    const staff = [
      fila({ person_id: 1, kind: "freelance", people: nombre("Camila") }),
      fila({ person_id: 1, kind: "freelance", people: nombre("Camila") }),
      fila({ person_id: 2, kind: "planta", people: nombre("Juan Planta") }),
    ];
    expect(aEvaluar(staff, Q)).toEqual([[1, "Camila"]]);
  });
  it("la silla vacía no se evalúa", () => {
    expect(aEvaluar([fila({ person_id: null, kind: "freelance" })], Q)).toEqual(
      [],
    );
  });
  it("quien fue freelance un día y planta otro se evalúa", () => {
    const staff = [
      fila({ person_id: 3, kind: "planta", people: nombre("Rosa") }),
      fila({ person_id: 3, kind: "freelance", people: nombre("Rosa") }),
    ];
    expect(aEvaluar(staff, Q)).toEqual([[3, "Rosa"]]);
  });
  it("solo planta: nadie que evaluar", () => {
    expect(aEvaluar([fila({ person_id: 2, kind: "planta" })], Q)).toEqual([]);
  });
  it("el staff del día que la ficha trajo para la propina NO se evalúa (caso #413 del lab)", () => {
    const staff = [
      fila({ person_id: 4, kind: "planta", people: nombre("Felipe") }),
      fila({
        person_id: 7,
        kind: "freelance",
        solo_propina: true,
        no_tip: true,
        people: nombre("Matias Zapata"),
      }),
    ];
    expect(aEvaluar(staff, Q)).toEqual([]);
  });
  it("la gente de otro evento del mismo día o sin evento no entra", () => {
    const staff = [
      fila({ person_id: 8, kind: "freelance", people: nombre("Del 462") }),
      fila({
        person_id: 9,
        kind: "freelance",
        quotation_id: "evento-462",
        people: nombre("Otra"),
      }),
      fila({
        person_id: 10,
        kind: "freelance",
        quotation_id: null,
        people: nombre("Staff sin evento"),
      }),
    ];
    expect(aEvaluar(staff, Q)).toEqual([[8, "Del 462"]]);
  });
});
