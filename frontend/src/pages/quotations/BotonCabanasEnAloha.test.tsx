// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import BotonCabanasEnAloha from "./BotonCabanasEnAloha";
import { getResumenDeCabanas } from "../../services/aloha.service";

vi.mock("../../contexts/AuthContext", () => ({
  useAuth: () => ({ userRole: "administrador" }),
}));
vi.mock("../../services/aloha.service", () => ({
  getResumenDeCabanas: vi.fn(),
}));
vi.mock("./CerrarCabanasEnAloha", () => ({ default: () => null }));

afterEach(cleanup);

const pintar = (conAlojamiento: boolean, cerradas: number) => {
  vi.mocked(getResumenDeCabanas).mockReset().mockResolvedValue({
    conectado: true,
    conAlojamiento,
    cerradas,
  });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <BotonCabanasEnAloha quotationId="q1" />
    </QueryClientProvider>,
  );
};

// Felipe, 13-12-2026: solo aparece si la cotización trae alojamiento.
describe("el botón «Cabañas en Aloha»", () => {
  it("aparece con alojamiento", async () => {
    pintar(true, 0);
    expect(await screen.findByText(/Cabañas en Aloha/)).toBeTruthy();
  });

  it("no aparece sin alojamiento", async () => {
    pintar(false, 0);
    await waitFor(() => expect(getResumenDeCabanas).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByText(/Cabañas en Aloha/)).toBeNull();
  });

  it("sigue si quedan cabañas cerradas, para liberarlas", async () => {
    pintar(false, 2);
    expect(await screen.findByText("2 cerradas")).toBeTruthy();
  });
});
