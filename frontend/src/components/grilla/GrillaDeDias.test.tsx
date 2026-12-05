// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import GrillaDeDias from "./GrillaDeDias";

// LOS DÍAS SIEMPRE A LA VISTA (Felipe, 04-12-2026): con `altoMaximo` la
// grilla se desplaza por dentro y la fila de los días queda pegada arriba.

afterEach(cleanup);

const base = {
  dias: ["2026-12-01", "2026-12-02"],
  diasFijos: new Set<string>(),
  onQuitarDia: () => {},
  columnaTitulo: "Evento · cargo",
  filas: [],
};

describe("GrillaDeDias con altoMaximo", () => {
  it("la fila de los días queda fija y la grilla se desplaza por dentro", () => {
    const { container } = render(
      <GrillaDeDias {...base} altoMaximo="max-h-[calc(100vh-13rem)]" />,
    );
    expect(container.querySelector("thead")).toHaveClass("sticky", "top-0");
    expect(container.firstElementChild).toHaveClass(
      "overflow-auto",
      "max-h-[calc(100vh-13rem)]",
    );
  });
  it("sin altoMaximo, como siempre (Gestión no cambia)", () => {
    const { container } = render(<GrillaDeDias {...base} />);
    expect(container.querySelector("thead")).not.toHaveClass("sticky");
    expect(container.firstElementChild).toHaveClass("overflow-x-auto");
  });
});
