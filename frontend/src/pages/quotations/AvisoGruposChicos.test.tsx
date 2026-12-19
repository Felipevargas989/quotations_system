// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import AvisoGruposChicos from "./AvisoGruposChicos";
import { bajoElMinimo } from "../../utils/gruposChicos";

afterEach(cleanup);

describe("el mínimo de personas del formulario público (19-12-2026)", () => {
  it("menos de 10, nada; 10 o más entra; sin mínimo, siempre entra", () => {
    expect(bajoElMinimo(10, 3, 0)).toBe(true);
    expect(bajoElMinimo(10, 8, 1)).toBe(true);
    expect(bajoElMinimo(10, 8, 2)).toBe(false);
    expect(bajoElMinimo(10, 13, 0)).toBe(false);
    expect(bajoElMinimo(null, 1, 0)).toBe(false);
    expect(bajoElMinimo(undefined, 1, 0)).toBe(false);
  });

  it("el aviso trae los dos botones con sus enlaces", () => {
    render(
      <AvisoGruposChicos
        minimo={10}
        enlaceReservas="www.valledelsolquillon.cl/cabanas"
        enlaceCarta="https://menu.fu.do/entrepinosquillon/qr-menu"
      />,
    );
    expect(
      screen.getByText("Cotizamos eventos desde 10 personas."),
    ).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: /Reservar cabaña/ })
        .getAttribute("href"),
    ).toBe("https://www.valledelsolquillon.cl/cabanas");
    expect(
      screen.getByRole("link", { name: /Ver la carta/ }).getAttribute("href"),
    ).toBe("https://menu.fu.do/entrepinosquillon/qr-menu");
  });

  it("sin enlaces, el aviso sale sin botones", () => {
    render(<AvisoGruposChicos minimo={10} />);
    expect(screen.queryByRole("link")).toBeNull();
  });
});
