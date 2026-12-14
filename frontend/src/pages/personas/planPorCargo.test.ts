import { describe, expect, it } from "vitest";
import type { Asignacion } from "../../types/people.types";
import {
  agruparPorCargo,
  compararCargos,
  costoPorEvento,
  lugarDelCargo,
  type Cobertura,
} from "./planPorCargo";

/** EL PLAN DEL DÍA POR CARGO (Felipe, 10-12-2026, doc 10 §25). */

let id = 0;
const jornada = (
  cargo: string,
  nombre: string | null,
  desde: string | null,
  extra: Partial<Asignacion> = {},
): Asignacion =>
  ({
    id: ++id,
    quotation_id: null,
    person_id: nombre === null ? null : id,
    day: "2026-12-10",
    role_id: null,
    kind: "planta",
    starts_at: desde,
    ends_at: desde ? "18:00:00" : null,
    break_minutes: 60,
    status: "confirmado",
    amount: null,
    notes: null,
    tip_amount: null,
    tip_pool_id: null,
    payroll_id: null,
    tip_payroll_id: null,
    people: nombre === null ? null : { name: nombre },
    management_resources: { id: 0, name: cargo },
    ...extra,
  }) as unknown as Asignacion;

// El jueves 10-12-2026, tal como estaba en la sábana.
const JUEVES = [
  jornada("Mantención", "Hernán Vargas", "10:00:00"),
  jornada("Garzón", "Paulo Lobos", "09:00:00", {
    quotation_id: "705",
    kind: "freelance",
    amount: 31000,
  }),
  jornada("Personal aseo", "Ana Luisa", "08:00:00"),
  jornada("Cocina", "Soledad Molina", "09:00:00"),
  jornada("Garzón", "Matias Zapata", "09:00:00", {
    quotation_id: "703",
    kind: "freelance",
    amount: 31000,
  }),
  jornada("Administrador", "Camila Carvajal", "09:00:00"),
  jornada("Mantención", "Claudio Osorio", "10:00:00"),
  jornada("Cocina", "Yuri Miller", "08:30:00", {
    quotation_id: "703",
    kind: "freelance",
    amount: 25000,
  }),
  jornada("Garzón", "Thiare Merino", "08:00:00", {
    quotation_id: "703",
    kind: "freelance",
    amount: 31000,
  }),
];

const nombres = (g: { gente: readonly Asignacion[] }) =>
  g.gente.map((a) => a.people?.name ?? "Falta por conseguir");

describe("el orden de los cargos", () => {
  it("cocina y desconches, garzón y aseo, el resto, administración, recepción y mantención (14-12-2026)", () => {
    const cargos = [
      "Mantención",
      "Recepción",
      "Salvavidas",
      "Personal aseo",
      "Guardia",
      "Garzón",
      "Desconches",
      "Administrador",
      "Cocina",
    ].sort(compararCargos);
    expect(cargos).toEqual([
      "Cocina",
      "Desconches",
      "Garzón",
      "Personal aseo",
      "Guardia",
      "Salvavidas",
      "Administrador",
      "Recepción",
      "Mantención",
    ]);
  });
  it("sin tildes ni mayúsculas, y los parecidos junto a los suyos", () => {
    expect(lugarDelCargo("Ayudante de COCINA")).toBe(lugarDelCargo("Cocina"));
    expect(lugarDelCargo("garzon extra")).toBe(lugarDelCargo("Garzón"));
    expect(lugarDelCargo("Aseo")).toBe(lugarDelCargo("Personal aseo"));
    expect(lugarDelCargo("MANTENCION")).toBe(lugarDelCargo("Mantención"));
  });
});

describe("agruparPorCargo — el jueves 10-12-2026", () => {
  const grupos = agruparPorCargo(JUEVES, new Map(), ["705", "703"]);

  it("los grupos en el orden de Felipe", () => {
    expect(grupos.map((g) => g.cargo)).toEqual([
      "Cocina",
      "Garzón",
      "Personal aseo",
      "Administrador",
      "Mantención",
    ]);
  });
  it("dentro del cargo, por hora de entrada; a igual hora, por nombre", () => {
    expect(nombres(grupos[0])).toEqual(["Yuri Miller", "Soledad Molina"]);
    expect(nombres(grupos[1])).toEqual([
      "Thiare Merino",
      "Matias Zapata",
      "Paulo Lobos",
    ]);
    expect(nombres(grupos[4])).toEqual(["Claudio Osorio", "Hernán Vargas"]);
  });
  it("el subtotal de cada cargo", () => {
    expect(grupos[0].costo).toBe(25000);
    expect(grupos[1].costo).toBe(93000);
    expect(grupos[2].costo).toBe(0);
  });
  it("personas y horas del cargo", () => {
    expect(grupos[1].personas).toBe(3);
    // 08:00, 09:00 y 09:00 hasta las 18:00, con una hora de colación.
    expect(grupos[1].horas).toBe(9 + 8 + 8);
  });
});

describe("la silla vacía y lo sin hora", () => {
  it("la silla vacía va al final de su cargo; sin hora, antes que ella", () => {
    const [g] = agruparPorCargo([
      jornada("Garzón", null, "07:00:00", { quotation_id: "703" }),
      jornada("Garzón", "Sin Hora", null),
      jornada("Garzón", "Temprano", "08:00:00"),
    ]);
    expect(nombres(g)).toEqual(["Temprano", "Sin Hora", "Falta por conseguir"]);
    expect(g.personas).toBe(2);
  });
});

describe("la cobertura sumada entre los eventos del día", () => {
  const cobertura: Cobertura = new Map([
    ["703|7", { cargo: "Garzón", necesita: 2 }],
    ["705|7", { cargo: "Garzón", necesita: 2 }],
    ["705|9", { cargo: "Bartender", necesita: 1 }],
    // De un evento que no es de este día: no suma.
    ["999|7", { cargo: "Garzón", necesita: 5 }],
  ]);
  const grupos = agruparPorCargo(JUEVES, cobertura, ["705", "703"]);
  const garzon = grupos.find((g) => g.cargo === "Garzón")!;
  const bartender = grupos.find((g) => g.cargo === "Bartender")!;

  it("«n de m»: lo que piden los dos eventos contra la gente con nombre", () => {
    expect(garzon.necesita).toBe(4);
    expect(garzon.sentados).toBe(3);
    expect(garzon.sinNadie).toEqual([]);
  });
  it("un cargo pedido sin nadie igual aparece, con el evento que lo pide", () => {
    expect(bartender.gente).toEqual([]);
    expect(bartender.necesita).toBe(1);
    expect(bartender.sentados).toBe(0);
    expect(bartender.sinNadie).toEqual(["705"]);
    // Un cargo del resto va después de aseo y antes de administración.
    expect(grupos.map((g) => g.cargo).slice(0, 4)).toEqual([
      "Cocina",
      "Garzón",
      "Personal aseo",
      "Bartender",
    ]);
  });
  it("un cargo que nadie pide no lleva «n de m»", () => {
    expect(grupos.find((g) => g.cargo === "Cocina")!.necesita).toBeUndefined();
  });
});

describe("costoPorEvento", () => {
  it("cada evento con su costo, en el orden de los eventos del día", () => {
    expect(costoPorEvento(JUEVES, ["705", "703"])).toEqual([
      { id: "705", monto: 31000 },
      { id: "703", monto: 87000 },
    ]);
  });
  it("la gente sin evento aparte, solo si suma", () => {
    const conAdicional = [
      ...JUEVES,
      jornada("Cocina", "Con Adicional", "09:00:00", { amount: 15000 }),
    ];
    const costos = costoPorEvento(conAdicional, ["705", "703"]);
    expect(costos[costos.length - 1]).toEqual({
      id: null,
      monto: 15000,
    });
  });
  it("un evento sin costo no sale", () => {
    expect(costoPorEvento(JUEVES, ["705", "703", "710"])).toHaveLength(2);
  });
});
