// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  asignar,
  quienAtiende,
  type Conversacion,
} from "../../services/conversaciones.service";
import QuienAtiende from "./QuienAtiende";

vi.mock("../../contexts/AuthContext", () => ({
  useAuth: () => ({ user: { id: "yo" } }),
}));
vi.mock("../../services/conversaciones.service", () => ({
  asignar: vi.fn(() => Promise.resolve()),
  quienAtiende: vi.fn(() => Promise.resolve()),
  getEquipo: vi.fn(() =>
    Promise.resolve([
      { id: "yo", nombre: "Felipe" },
      { id: "cami", nombre: "Camila" },
    ]),
  ),
}));

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

const abrir = async (
  chat: Partial<Conversacion>,
  belia: boolean,
  sePuedeDejar = true,
) => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <QuienAtiende
        conversacion={
          { id: 7, canal_id: 1, estado: "persona", ...chat } as Conversacion
        }
        belia={belia}
        sePuedeDejar={sePuedeDejar}
        onCambio={() => 0}
      />
    </QueryClientProvider>,
  );
  fireEvent.click(await screen.findByRole("button", { name: /Quién atiende/ }));
  await screen.findByRole("menuitem", { name: /Camila/ });
};
const elegir = (nombre: string) =>
  fireEvent.click(screen.getByRole("menuitem", { name: nombre }));

describe("quién atiende el chat", () => {
  it("se le toma a Bela", async () => {
    await abrir({ estado: "belia" }, true);
    elegir("Lo tomo yo");
    await waitFor(() =>
      expect(quienAtiende).toHaveBeenCalledWith(7, "persona"),
    );
  });

  it("de noche, lo que pasa a Recepción en la mañana también se toma", async () => {
    await abrir({ asignada_a: "recep", asignada_nombre: "Recepción" }, true);
    elegir("Lo tomo yo");
    await waitFor(() => expect(asignar).toHaveBeenCalledWith(7, "yo"));
  });

  it("se le devuelve a Bela", async () => {
    await abrir({ asignada_a: "yo" }, false);
    elegir("Que siga Bela");
    await waitFor(() => expect(quienAtiende).toHaveBeenCalledWith(7, "belia"));
  });

  it("no se le deja a Bela donde no puede", async () => {
    await abrir({}, false, false);
    expect(screen.queryByRole("menuitem", { name: /Bela/ })).toBeNull();
  });

  it("se le toma a otra persona", async () => {
    await abrir({ asignada_a: "cami", asignada_nombre: "Camila" }, false);
    elegir("Lo tomo yo");
    await waitFor(() => expect(asignar).toHaveBeenCalledWith(7, "yo"));
  });

  it("elegir a quien ya lo lleva no hace nada", async () => {
    await abrir({ asignada_a: "cami", asignada_nombre: "Camila" }, false);
    elegir("Lo lleva Camila");
    expect(asignar).not.toHaveBeenCalled();
  });
});
