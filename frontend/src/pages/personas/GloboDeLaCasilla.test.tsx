// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { Asignacion } from "../../types/people.types";
import { ConGlobo } from "./GloboDeLaCasilla";

// VER QUIÉN ESTÁ SIN PINCHAR (Felipe, 04-12-2026): al pasar el mouse por
// una casilla con gente, el globo dice quién, qué horario y cuánto, el
// total del día y cuántos faltan.

afterEach(cleanup);

const jornada = (
  id: number,
  nombre: string,
  extra: Partial<Asignacion> = {},
): Asignacion =>
  ({
    id,
    quotation_id: "q-1",
    person_id: id,
    day: "2026-12-01",
    role_id: 7,
    kind: "freelance",
    starts_at: "18:00:00",
    ends_at: "02:00:00",
    break_minutes: 30,
    status: "confirmado",
    amount: 35000,
    notes: null,
    tip_amount: null,
    tip_pool_id: null,
    payroll_id: null,
    tip_payroll_id: null,
    people: { name: nombre },
    ...extra,
  }) as unknown as Asignacion;

describe("el globo de la casilla", () => {
  it("muestra nombre, horario, monto, el total y cuántos faltan", () => {
    render(
      <ConGlobo
        gente={[
          jornada(1, "Ana Pérez"),
          jornada(2, "Luis Soto", {
            status: "por_confirmar",
            starts_at: "19:00:00",
            ends_at: "01:00:00",
            amount: 30000,
          }),
        ]}
        necesita={6}
      >
        <button type="button">2/6</button>
      </ConGlobo>,
    );
    expect(screen.queryByRole("tooltip")).toBeNull();
    fireEvent.mouseEnter(
      screen.getByRole("button", { name: /2\/6/ }).parentElement!,
    );
    const globo = screen.getByRole("tooltip");
    expect(globo).toHaveTextContent("Ana Pérez");
    expect(globo).toHaveTextContent("18:00–02:00");
    expect(globo).toHaveTextContent("$35.000");
    expect(globo).toHaveTextContent("Luis Soto");
    expect(globo).toHaveTextContent("por confirmar");
    expect(globo).toHaveTextContent("19:00–01:00");
    expect(globo).toHaveTextContent("$30.000");
    expect(globo).toHaveTextContent("Total del día$65.000");
    expect(globo).toHaveTextContent("Faltan 4");
  });

  it("la planta dice «planta» y no suma; sin sillas que faltan, no dice «Faltan»", () => {
    render(
      <ConGlobo
        gente={[jornada(1, "Rosa Díaz", { kind: "planta", amount: null })]}
        necesita={1}
        aviso="Día liquidado: para cambiarlo, devuélvelo a Liquidación"
      >
        <div>1</div>
      </ConGlobo>,
    );
    fireEvent.mouseEnter(screen.getByText("1").parentElement!);
    const globo = screen.getByRole("tooltip");
    expect(globo).toHaveTextContent("Día liquidado");
    expect(globo).toHaveTextContent("planta");
    expect(globo).toHaveTextContent("Total del día$0");
    expect(globo).not.toHaveTextContent("Faltan");
  });

  it("una casilla vacía no lleva globo", () => {
    render(
      <ConGlobo gente={[]} necesita={4}>
        <button type="button">0/4</button>
      </ConGlobo>,
    );
    fireEvent.mouseEnter(screen.getByRole("button"));
    expect(screen.queryByRole("tooltip")).toBeNull();
  });
});
