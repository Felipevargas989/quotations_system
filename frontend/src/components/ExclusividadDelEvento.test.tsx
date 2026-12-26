// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ExclusividadDelEvento from "./ExclusividadDelEvento";

const { updateQuotation } = vi.hoisted(() => ({ updateQuotation: vi.fn() }));
vi.mock("../services/quotations.service", () => ({ updateQuotation }));

const pintar = (
  o: Partial<Parameters<typeof ExclusividadDelEvento>[0]> = {},
) => {
  const onGuardada = vi.fn();
  render(
    <ExclusividadDelEvento
      quotationId="q481"
      exclusividad={false}
      puedeEditar
      onGuardada={onGuardada}
      {...o}
    />,
  );
  return { onGuardada, boton: screen.getByRole("switch") };
};

describe("ExclusividadDelEvento", () => {
  afterEach(cleanup);
  beforeEach(() => {
    updateQuotation.mockReset().mockResolvedValue({ data: {}, error: null });
  });

  it("guarda solo la exclusividad, sin tocar la plata", async () => {
    const { boton, onGuardada } = pintar();
    expect(boton.getAttribute("aria-checked")).toBe("false");
    fireEvent.click(boton);
    await waitFor(() => expect(onGuardada).toHaveBeenCalled());
    expect(updateQuotation).toHaveBeenCalledWith(
      { exclusividad: true },
      "q481",
    );
  });

  it("con una estadía aceptada esos días pregunta, y solo con el sí la prende", async () => {
    updateQuotation.mockRejectedValueOnce({
      response: {
        data: {
          codigo: "HAY_ESTADIAS",
          message: "Esos días está alojado Joker (N° 711), del 22-11 al 27-11.",
        },
      },
    });
    const { boton, onGuardada } = pintar();
    fireEvent.click(boton);
    await screen.findByText(/está alojado Joker/);
    expect(onGuardada).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Sí" }));
    await waitFor(() => expect(onGuardada).toHaveBeenCalled());
    expect(updateQuotation).toHaveBeenLastCalledWith(
      { exclusividad: true, exclusividad_con_estadias: true },
      "q481",
    );
  });

  it("si viene entre los servicios, está prendida y no se mueve", () => {
    const { boton } = pintar({
      items: { fixed_services: [{ nombre: "Exclusividad Full" }] },
    });
    expect(boton.getAttribute("aria-checked")).toBe("true");
    expect((boton as HTMLButtonElement).disabled).toBe(true);
  });

  it("quien no edita la cotización tampoco la mueve", () => {
    expect(
      (pintar({ puedeEditar: false }).boton as HTMLButtonElement).disabled,
    ).toBe(true);
  });
});
