// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Asignacion } from "../../types/people.types";
import { cuerpoDeLaHoja } from "../../utils/imprimirHoja";
import { agruparPorCargo } from "./planPorCargo";
import TablaPorCargo from "./TablaPorCargo";

/** LA TABLA DEL PLAN DEL DÍA, POR CARGO (doc 10 §25, 10-12-2026). */

// Las tareas no se prueban acá (TareasDelPlan.test.tsx): sin el motor.
vi.mock("../../services/tareas-del-dia.service", () => ({
  getTareasDelDia: vi.fn(),
  guardarTareasDeLaPersona: vi.fn(),
  guardarTareasGenerales: vi.fn(),
}));

afterEach(cleanup);

const jornada = (
  id: number,
  cargo: string,
  nombre: string | null,
  extra: Partial<Asignacion> = {},
): Asignacion =>
  ({
    id,
    quotation_id: null,
    person_id: nombre === null ? null : id,
    day: "2026-12-10",
    role_id: null,
    kind: "planta",
    starts_at: "09:00:00",
    ends_at: "18:00:00",
    break_minutes: 60,
    status: "confirmado",
    amount: null,
    people: nombre === null ? null : { name: nombre },
    management_resources: { id: 0, name: cargo },
    ...extra,
  }) as unknown as Asignacion;

const GENTE = [
  jornada(1, "Cocina", "Soledad Molina"),
  jornada(2, "Garzón", "Thiare Merino", {
    quotation_id: "703",
    kind: "freelance",
    amount: 31000,
  }),
];
const EVENTOS = new Map([["703", { numero: 703, cliente: "Colegio X" }]]);

const armar = () =>
  render(
    <TablaPorCargo
      grupos={agruparPorCargo(
        GENTE,
        new Map([["705|9", { cargo: "Bartender", necesita: 1 }]]),
        ["703", "705"],
      )}
      eventos={new Map([...EVENTOS, ["705", { numero: 705, cliente: "Y" }]])}
    />,
  );

describe("TablaPorCargo", () => {
  it("el cargo es el título del grupo y el evento una etiqueta con el cliente", () => {
    armar();
    expect(screen.getByText("Cocina")).toBeInTheDocument();
    expect(screen.getAllByText("#703")[0]).toHaveAttribute(
      "title",
      "Colegio X",
    );
    expect(screen.getByText("freelance")).toBeInTheDocument();
    expect(screen.getByText("$31.000", { selector: "td" })).toBeInTheDocument();
  });
  it("un cargo pedido sin nadie: «nadie puesto todavía» con el evento que lo pide", () => {
    armar();
    expect(screen.getByText("nadie puesto todavía")).toBeInTheDocument();
    expect(screen.getByText("· 0 de 1")).toBeInTheDocument();
  });
  it("en la hoja: cada cargo salta entero, «#703» en texto, sin tipo ni dinero", () => {
    const { container } = armar();
    const html = cuerpoDeLaHoja(container);
    expect(container.querySelectorAll("tbody[data-bloque-hoja]")).toHaveLength(
      3,
    );
    expect(html).toContain("#703");
    expect(html).toContain("Llegó");
    expect(html).not.toContain("$");
    expect(html).not.toContain("freelance");
  });
});
