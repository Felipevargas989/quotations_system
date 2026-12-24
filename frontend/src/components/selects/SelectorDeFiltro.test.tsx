// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import SelectorDeFiltro from "./SelectorDeFiltro";

afterEach(cleanup);

const pintar = (valor = "abiertas") => {
  const onElegir = vi.fn();
  render(
    <SelectorDeFiltro
      titulo="Estado"
      opciones={[
        { valor: "abiertas", nombre: "Abiertas" },
        { valor: "sin_responder", nombre: "Sin responder", cantidad: 4 },
        { valor: "cerradas", nombre: "Cerradas" },
      ]}
      valor={valor}
      sinFiltrar="abiertas"
      onElegir={onElegir}
      aviso={{ cantidad: 4, texto: "4 sin responder" }}
    />,
  );
  return { onElegir, boton: screen.getByRole("combobox") };
};

describe("SelectorDeFiltro", () => {
  it("cerrado dice qué filtra, lo elegido y el aviso", () => {
    const { boton } = pintar();
    expect(boton).toHaveAccessibleName("Estado: Abiertas. 4 sin responder");
    expect(boton).toHaveTextContent("4");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("se pone azul solo cuando filtra", () => {
    expect(pintar().boton).not.toHaveClass("bg-blue-50");
    cleanup();
    expect(pintar("cerradas").boton).toHaveClass("bg-blue-50");
  });

  it("con el mouse: abre, elige y se cierra", async () => {
    const { onElegir, boton } = pintar();
    await userEvent.click(boton);
    expect(screen.getAllByRole("option")).toHaveLength(3);
    await userEvent.click(screen.getByRole("option", { name: /Cerradas/ }));
    expect(onElegir).toHaveBeenCalledWith("cerradas");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("con el teclado parte en lo elegido, y Enter o Espacio eligen", async () => {
    const { onElegir, boton } = pintar();
    boton.focus();
    await userEvent.keyboard("{ArrowDown}{ArrowDown}{Enter}");
    expect(onElegir).toHaveBeenLastCalledWith("sin_responder");
    await userEvent.keyboard("{Enter}{ArrowUp} ");
    expect(onElegir).toHaveBeenLastCalledWith("cerradas");
    expect(boton).toHaveFocus();
  });

  it("Escape y pinchar afuera cierran sin elegir", async () => {
    const { onElegir, boton } = pintar();
    await userEvent.click(boton);
    await userEvent.keyboard("{ArrowDown}{Escape}");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    await userEvent.click(boton);
    await userEvent.click(document.body);
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(onElegir).not.toHaveBeenCalled();
  });
});
