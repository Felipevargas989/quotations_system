// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PersonaConTurnos } from "../../services/turnos.service";
import ConfirmacionesDePlanificacion from "./ConfirmacionesDePlanificacion";

// EL BUSCADOR DE CONFIRMACIONES (doc 10 §27, 15-12-2026): por nombre o
// cargo, sin tildes, y junto con los contadores.

vi.mock("../../services/turnos.service", () => ({
  getConfirmaciones: vi.fn(),
  prepararEnlaces: vi.fn(),
  marcarEnviado: vi.fn(),
}));

const persona = (
  person_id: number,
  nombre: string,
  cargo: string,
  estado: "si" | "no" | "pendiente",
): PersonaConTurnos => ({
  person_id,
  nombre,
  bloqueada: false,
  tiene_telefono: true,
  cargos: [cargo],
  turnos: [
    {
      id: person_id,
      day: "2026-12-16",
      starts_at: "09:00",
      ends_at: "19:00",
      amount: 40000,
      evento: null,
      estado,
    },
  ],
  enlace: { url: "u", whatsapp: "w", enviado_en: null, abierto_en: null },
});

beforeEach(() => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ConfirmacionesDePlanificacion
        personas={[
          persona(1, "José Soto", "Garzón", "pendiente"),
          persona(2, "Ana Ruiz", "Garzón", "no"),
          persona(3, "Luis Vera", "Cocina", "pendiente"),
          persona(4, "Eva Lara", "Garzón", "si"),
        ]}
        sinLink={0}
        preparar={vi.fn()}
        periodo="14 al 20 de diciembre"
      />
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByRole("button", { name: /por confirmar/ }));
});
afterEach(cleanup);

const buscar = (value: string) =>
  fireEvent.change(screen.getByLabelText("Buscar por nombre o cargo"), {
    target: { value },
  });

describe("Confirmaciones", () => {
  it("solo muestra a quien le falta o no puede", () => {
    expect(screen.getByText("José Soto")).toBeInTheDocument();
    expect(screen.getByText("Ana Ruiz")).toBeInTheDocument();
    expect(screen.queryByText("Eva Lara")).toBeNull();
  });

  it("con todo confirmado no aparece", () => {
    cleanup();
    const { container } = render(
      <ConfirmacionesDePlanificacion
        personas={[persona(4, "Eva Lara", "Garzón", "si")]}
        sinLink={0}
        preparar={vi.fn()}
        periodo="14 al 20 de diciembre"
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("encuentra por nombre sin tilde y no mueve los contadores", () => {
    buscar("jose");
    expect(screen.getByText("José Soto")).toBeInTheDocument();
    expect(screen.queryByText("Ana Ruiz")).toBeNull();
    expect(
      screen.getByRole("button", { name: /^2\s*Sin enviar$/ }),
    ).toBeInTheDocument();
  });

  it("encuentra por cargo, dentro del contador marcado", () => {
    buscar("garzon");
    expect(screen.getByText("José Soto")).toBeInTheDocument();
    expect(screen.getByText("Ana Ruiz")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /No puede un día/ }));
    expect(screen.queryByText("José Soto")).toBeNull();
    expect(screen.getByText("Ana Ruiz")).toBeInTheDocument();
  });

  it("sin nadie lo dice, y limpiar devuelve la lista", () => {
    buscar("zzz");
    expect(screen.getByText(/Nadie con ese nombre o cargo/)).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Limpiar búsqueda" }));
    expect(screen.getByText("Luis Vera")).toBeInTheDocument();
  });
});
