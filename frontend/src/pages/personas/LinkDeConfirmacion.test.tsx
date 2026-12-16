// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as servicio from "../../services/turnos.service";
import type { PersonaConTurnos } from "../../services/turnos.service";
import type { Persona } from "../../types/people.types";
import LinkDeConfirmacion, { CopiarLinkDeLaFicha } from "./LinkDeConfirmacion";

// EL LINK DE CADA UNO (doc 10 §27.2, 15-12-2026): el botón sale con la ficha,
// con o sin turnos; la franja, solo cuando falta algo.

vi.mock("../../services/turnos.service", () => ({
  getConfirmaciones: vi.fn(),
  prepararEnlaces: vi.fn(),
  marcarEnviado: vi.fn(),
  linkDePersona: vi.fn(),
}));
const s = vi.mocked(servicio);
const copiado = vi.fn();

const conTurno = (estado: "si" | "no" | "pendiente"): PersonaConTurnos => ({
  person_id: 1,
  nombre: "José Soto",
  bloqueada: false,
  tiene_telefono: true,
  cargos: ["Garzón"],
  turnos: [
    {
      id: 1,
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

const pintar = (mas: Partial<Persona>, personas: PersonaConTurnos[] = []) => {
  s.getConfirmaciones.mockResolvedValue({ personas });
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <CopiarLinkDeLaFicha
        persona={
          {
            id: 1,
            name: "José Soto",
            status: "activa",
            default_kind: "freelance",
            ...mas,
          } as Persona
        }
      />
      <LinkDeConfirmacion personId={1} />
    </QueryClientProvider>,
  );
};
const boton = () => screen.queryByRole("button", { name: /Copiar el link/ });

beforeEach(() => {
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText: copiado },
  });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("el link en la ficha", () => {
  it("está desde el principio, y si el link viene en camino lo espera", async () => {
    let llegar: (url: string) => void = () => undefined;
    s.linkDePersona.mockReturnValue(new Promise((r) => (llegar = r)));
    pintar({});
    fireEvent.click(boton()!);
    expect(copiado).not.toHaveBeenCalled();
    llegar("https://x/t/abc");
    await waitFor(() =>
      expect(copiado).toHaveBeenCalledWith("https://x/t/abc"),
    );
    await waitFor(() => expect(s.marcarEnviado.mock.calls[0][0]).toBe(1));
    expect(s.linkDePersona).toHaveBeenCalledTimes(1);
  });

  it("no está en una persona bloqueada ni en la planta", () => {
    pintar({ status: "bloqueada" });
    expect(boton()).toBeNull();
    cleanup();
    pintar({ default_kind: "planta" });
    expect(boton()).toBeNull();
    expect(s.linkDePersona).not.toHaveBeenCalled();
  });

  it("la franja sale si falta confirmar, y no con todo confirmado", async () => {
    s.linkDePersona.mockResolvedValue("u");
    pintar({}, [conTurno("pendiente")]);
    expect(await screen.findByText("Link de confirmación")).toBeVisible();
    cleanup();
    pintar({}, [conTurno("si")]);
    await waitFor(() => expect(s.getConfirmaciones).toHaveBeenCalledTimes(2));
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByText("Link de confirmación")).toBeNull();
    expect(boton()).toBeVisible();
  });
});
