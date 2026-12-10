// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import FranjaDePendientes from "./FranjaDePendientes";
import { DIAS_DE_ALERTA, diasDesde, masAntiguosPrimero } from "./antiguedad";
import { resumenDe } from "./resumenDeLaFranja";

// Doc 19 §9.74: lo pendiente plegado en una franja de una línea.

const filas = (limite: number | null) => (
  <p>{limite == null ? "todos" : `los primeros ${limite}`}</p>
);

describe("la franja de lo pendiente", () => {
  afterEach(cleanup);
  it("parte cerrada, con cuántos, cuánto y el chip rojo de los atrasados", () => {
    render(
      <FranjaDePendientes
        que="Por facturar"
        cuantos={5}
        monto={1234567}
        atrasados={2}
      >
        {filas}
      </FranjaDePendientes>,
    );
    expect(screen.getByText("Por facturar: 5")).toBeInTheDocument();
    expect(screen.getByText("$1.234.567")).toBeInTheDocument();
    expect(
      screen.getByText(`2 con más de ${DIAS_DE_ALERTA} días`),
    ).toBeInTheDocument();
    expect(screen.queryByText(/los primeros|todos/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Por facturar: 5/ }));
    expect(screen.getByText("los primeros 3")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Ver los 5" }));
    expect(screen.getByText("todos")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Ver los 5" })).toBeNull();
    // Ocultar y volver a abrir: otra vez los 3 primeros.
    fireEvent.click(screen.getByRole("button", { name: /Ocultar/ }));
    fireEvent.click(screen.getByRole("button", { name: /Ver$/ }));
    expect(screen.getByText("los primeros 3")).toBeInTheDocument();
  });

  it("sin atrasados no hay chip rojo, con 3 o menos no hay «Ver los N», y sin pendientes no se dibuja", () => {
    const { container, rerender } = render(
      <FranjaDePendientes que="Por aprobar" cuantos={2} monto={0} atrasados={0}>
        {filas}
      </FranjaDePendientes>,
    );
    expect(screen.queryByText(/con más de/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Por aprobar: 2/ }));
    expect(screen.queryByRole("button", { name: /Ver los/ })).toBeNull();
    rerender(
      <FranjaDePendientes que="Por aprobar" cuantos={0} monto={0} atrasados={0}>
        {filas}
      </FranjaDePendientes>,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("los días y el resumen: más de 7 cuenta, 7 justos no", () => {
    const hoy = "2026-12-09";
    expect(diasDesde("2026-12-01T00:00:00+00:00", hoy)).toBe(8);
    expect(diasDesde("2026-12-02", hoy)).toBe(7);
    expect(diasDesde("2026-12-20", hoy)).toBe(-11);
    expect(diasDesde(null, hoy)).toBeNull();
    const r = resumenDe(
      [
        { f: "2026-12-01", m: 100 },
        { f: "2026-12-02", m: 50 },
        { f: null, m: 25 },
      ],
      (x) => x.m,
      (x) => x.f,
      hoy,
    );
    expect(r).toEqual({ cuantos: 3, monto: 175, atrasados: 1 });
    expect(
      masAntiguosPrimero(
        [{ f: null }, { f: "2026-12-05" }, { f: "2026-11-30" }],
        (x) => x.f,
      ),
    ).toEqual([{ f: "2026-11-30" }, { f: "2026-12-05" }, { f: null }]);
  });
});
