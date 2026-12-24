// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type {
  CotizacionEnElChat,
  FichaDelCliente,
} from "../../services/conversaciones.service";
import Cabanas from "./Cabanas";
import Historia from "./Historia";

const getCabanas = vi.fn();
vi.mock("../../services/conversaciones.service", () => ({
  getCabanas: (...a: unknown[]) => getCabanas(...a) as unknown,
}));
afterEach(cleanup);

const cot = (
  n: number,
  quotation_status: string,
  people_count: number,
): CotizacionEnElChat => ({
  id: String(n),
  quotation_number: n,
  quotation_status,
  event_type: "Paseo",
  event_date: "2026-10-12T00:00:00Z",
  people_count,
  total_amount: 1000,
  saldo: null,
});

const historia = (cotizaciones: CotizacionEnElChat[]) =>
  render(
    <Historia
      f={
        {
          ve_cotizaciones: true,
          cotizaciones,
          otros_chats: [],
        } as unknown as FichaDelCliente
      }
      canales={[]}
      onAbrir={vi.fn()}
    />,
  );

it("muestra la última cotización y deja las demás a un clic", () => {
  historia([
    cot(1, "realizada", 80),
    cot(3, "enviada", 120),
    cot(2, "rechazada", 300),
  ]);
  expect(screen.getByText("Última cotización")).toBeInTheDocument();
  expect(screen.getByText("N° 3").closest("a")).toHaveAttribute(
    "href",
    "/negocio/3",
  );
  expect(screen.queryByText("N° 2")).toBeNull();
  fireEvent.click(screen.getByText("Ver las 3"));
  expect(screen.getByText("N° 1")).toBeInTheDocument();
});

it("sin cotizaciones no muestra nada", () => {
  historia([]);
  expect(screen.queryByText("Última cotización")).toBeNull();
});

const cabanas = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Cabanas chat={1} />
    </QueryClientProvider>,
  );
const estadia = (id: string, estado: string, noches: number) => ({
  id,
  codigo: id,
  cabana: "Cabaña para 2 Personas",
  llegada: "2026-01-09",
  salida: "2026-01-10",
  noches,
  estado,
});

it("cuenta solo las estadías hechas y deja las canceladas al final", async () => {
  getCabanas.mockResolvedValue([
    estadia("A", "cancelled", 9),
    estadia("B", "checked_out", 1),
    estadia("C", "checked_out", 4),
    estadia("D", "confirmed", 2),
  ]);
  cabanas();
  expect(
    await screen.findByText("Se alojó 2 veces · 5 noches"),
  ).toBeInTheDocument();
  expect(screen.queryByText("Cancelada")).toBeNull();
  fireEvent.click(screen.getByText("Ver las 4"));
  expect(screen.getByText("Cancelada")).toBeInTheDocument();
});

it("si Aloha no responde lo dice, y sin historial no aparece", async () => {
  getCabanas.mockRejectedValue(new Error("x"));
  cabanas();
  expect(await screen.findByText("No se pudo leer Aloha.")).toBeInTheDocument();
  cleanup();
  for (const nada of [null, []]) {
    getCabanas.mockClear().mockResolvedValue(nada);
    cabanas();
    await vi.waitFor(() => expect(getCabanas).toHaveBeenCalled());
    expect(screen.queryByText("Cabañas")).toBeNull();
    cleanup();
  }
});
