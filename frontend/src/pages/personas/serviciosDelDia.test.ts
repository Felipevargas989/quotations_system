import { describe, expect, it } from "vitest";
import { serviciosDelDia } from "./serviciosDelDia";

/** Las categorías sin horario (migración 218, 29-11-2026): los servicios de
 *  ingreso (tickets, entrada) no salen en el resumen del día. */
describe("serviciosDelDia — categorías sin horario", () => {
  const items = {
    variable_services: [
      { category: "Desayunos", day: 1, people: 40 },
      { category: "Entradas Diarias", day: 1, people: 40 },
      { category: "Almuerzos & Cenas", day: 1, people: 40 },
      { category: "Almuerzos & Cenas", day: 1, people: 40 },
    ],
  };
  const horas = { "Almuerzos & Cenas#2": "20:00" };

  it("sin categorías apagadas, salen todos (como hoy)", () => {
    expect(serviciosDelDia(items, horas, 1, 1, 40, false)).toHaveLength(4);
  });
  it("la categoría sin horario no sale, sin importar tildes ni mayúsculas", () => {
    const r = serviciosDelDia(items, horas, 1, 1, 40, false, new Set(["entradas diarias"]));
    expect(r.map((s) => s.nombre)).not.toContain("Entradas Diarias");
    expect(r).toHaveLength(3);
  });
  it("las claves de los demás no se corren: la cena sigue con su hora", () => {
    const r = serviciosDelDia(items, horas, 1, 1, 40, false, new Set(["entradas diarias"]));
    expect(r.find((s) => s.clave === "Almuerzos & Cenas#2")?.hora).toBe("20:00");
  });
});
