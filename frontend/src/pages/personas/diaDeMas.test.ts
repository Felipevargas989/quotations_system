import { describe, it, expect } from "vitest";
import {
  quedaDormida,
  semanaConUnDiaDeMas,
  tieneElDiaQuitado,
} from "./diaDeMas";
import type { Asignacion, Persona } from "../../types/people.types";

/**
 * El caso real (10-12-2026): Alejandra, planta de cocina, libres martes
 * y miércoles. Semana del domingo 6 al sábado 12 de diciembre: cambió
 * el jueves 10 por el martes 8, y después la llamaron igual el jueves.
 */
const alejandra = {
  id: 9,
  name: "Alejandra",
  default_kind: "planta",
  default_role_id: 33,
  days_off: [2, 3],
} as unknown as Persona;

let siguiente = 1;
const fila = (day: string, extra: Partial<Asignacion> = {}): Asignacion =>
  ({
    id: siguiente++,
    quotation_id: null,
    person_id: 9,
    day,
    role_id: 33,
    kind: "planta",
    status: "confirmado",
    amount: null,
    ajuste: null,
    solo_propina: false,
    ...extra,
  }) as unknown as Asignacion;

const semanaConElCambio = [
  fila("2026-12-06"),
  fila("2026-12-07"),
  fila("2026-12-08", { ajuste: "trabaja" }),
  fila("2026-12-10", { ajuste: "descansa" }),
  fila("2026-12-11"),
  fila("2026-12-12"),
];

describe("tieneElDiaQuitado", () => {
  it("el jueves que le quitaron cuenta como quitado", () => {
    expect(tieneElDiaQuitado(semanaConElCambio, 9, "2026-12-10")).toBe(true);
  });
  it("un día con jornada normal no está quitado", () => {
    expect(tieneElDiaQuitado(semanaConElCambio, 9, "2026-12-11")).toBe(false);
  });
  it("el descanso de otra persona no cuenta", () => {
    expect(tieneElDiaQuitado(semanaConElCambio, 6, "2026-12-10")).toBe(false);
  });
});

describe("semanaConUnDiaDeMas", () => {
  it("volver al jueves con el martes ya trabajado es un día de más", () => {
    expect(
      semanaConUnDiaDeMas(alejandra, "2026-12-10", semanaConElCambio),
    ).toBe(true);
  });

  it("devolverle el jueves sin haber agregado otro día no pregunta", () => {
    const sinElMartes = semanaConElCambio.filter(
      (a) => String(a.day) !== "2026-12-08",
    );
    expect(semanaConUnDiaDeMas(alejandra, "2026-12-10", sinElMartes)).toBe(
      false,
    );
  });

  it("el martes pagado como freelance no cuenta en su semana", () => {
    const martesFreelance = semanaConElCambio.map((a) =>
      String(a.day) === "2026-12-08"
        ? ({ ...a, kind: "freelance", ajuste: null } as Asignacion)
        : a,
    );
    expect(semanaConUnDiaDeMas(alejandra, "2026-12-10", martesFreelance)).toBe(
      false,
    );
  });

  it("la planta que la liquidación trae a un evento no cuenta", () => {
    const sinElMartes = semanaConElCambio.filter(
      (a) => String(a.day) !== "2026-12-08",
    );
    const conTraida = [
      ...sinElMartes,
      fila("2026-12-09", { quotation_id: "evento" }),
    ];
    expect(semanaConUnDiaDeMas(alejandra, "2026-12-10", conTraida)).toBe(false);
  });

  it("a un freelance nunca se le pregunta", () => {
    const freelance = { ...alejandra, default_kind: "freelance" } as Persona;
    expect(
      semanaConUnDiaDeMas(freelance, "2026-12-10", semanaConElCambio),
    ).toBe(false);
  });
});

describe("quedaDormida (gemela de removeStaff)", () => {
  it("su jornada de planta se duerme", () => {
    expect(quedaDormida(fila("2026-12-10"), alejandra)).toBe(true);
  });
  it("el freelance en un día de su patrón también se duerme", () => {
    expect(
      quedaDormida(fila("2026-12-10", { kind: "freelance" }), alejandra),
    ).toBe(true);
  });
  it("lo agregado en su día libre se borra", () => {
    expect(
      quedaDormida(fila("2026-12-08", { ajuste: "trabaja" }), alejandra),
    ).toBe(false);
    expect(
      quedaDormida(fila("2026-12-08", { kind: "freelance" }), alejandra),
    ).toBe(false);
  });
  it("una fila de evento nunca", () => {
    expect(
      quedaDormida(fila("2026-12-10", { quotation_id: "evento" }), alejandra),
    ).toBe(false);
  });
});
