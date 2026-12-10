// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "../../services/aloha.service";
import type { ReservaPorBoletear } from "../../services/aloha.service";
import CabanasPorBoletear from "./CabanasPorBoletear";

// «CABAÑAS» (doc 26 §4): lo pagado en Aloha por boletear. El monto no se
// escribe; recepción elige el medio y el correo y manda la solicitud. Desde
// el 02-12-2026 (§5.6) aparece al check-in, con su chip.

vi.mock("../../services/aloha.service", () => ({
  getPorBoletearAloha: vi.fn(),
  boletearReserva: vi.fn(),
  marcarYaBoleteada: vi.fn(),
}));
// La factura usa `CamposDelReceptor`, que busca el RUT por la API.
vi.mock("../../services/facturas.service", () => ({
  buscarRazonSocial: vi.fn(() => Promise.resolve(null)),
}));
vi.mock("../../components/toast/Toast", () => ({
  toast: { error: vi.fn(), success: vi.fn(), warn: vi.fn() },
}));

const reserva = (r: Partial<ReservaPorBoletear>): ReservaPorBoletear => ({
  reserva_id: "01a22cba-4f28-73ae-bc13-8cb3accfcd2a",
  codigo: "VDSQ-000623",
  cabana: "Cabaña para 2 Personas",
  numero: "4",
  huesped: "Felipe",
  correo: "felipe@valledelsolquillon.cl",
  llegada: "2026-12-18",
  salida: "2026-12-20",
  noches: 2,
  estado: "checked_in",
  total: 300000,
  pagado: 100000,
  saldo: 200000,
  boleteado: 0,
  por_boletear: 100000,
  en_camino: false,
  motivo: "check_in",
  atrasada: false,
  revisar: false,
  ...r,
});

const pintar = (solicita = true) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <CabanasPorBoletear solicita={solicita} />
    </QueryClientProvider>,
  );

beforeEach(() => {
  vi.mocked(api.getPorBoletearAloha).mockResolvedValue({
    conectado: true,
    reservas: [
      reserva({}),
      reserva({
        reserva_id: "otra",
        codigo: "VDSQ-000700",
        numero: "8",
        estado: "confirmed",
        motivo: "sin_check_in",
        atrasada: true,
      }),
      reserva({
        reserva_id: "revertida",
        codigo: "VDSQ-000701",
        pagado: 0,
        boleteado: 50000,
        por_boletear: 0,
        revisar: true,
      }),
    ],
  });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("Cabañas por boletear", () => {
  it("muestra cada reserva con la cabaña, lo pagado y lo que falta boletear", async () => {
    pintar();
    expect(await screen.findByText("VDSQ-000623")).toBeInTheDocument();
    expect(screen.getAllByText("Cabaña 4").length).toBeGreaterThan(0);
    expect(screen.getAllByText("18-12 al 20-12").length).toBe(3);
    expect(screen.getAllByText("$100.000").length).toBeGreaterThan(0);
  });

  it("cada fila dice si hizo check-in o si pasó su llegada sin check-in", async () => {
    pintar();
    await screen.findByText("VDSQ-000623");
    expect(screen.getAllByText("Check-in").length).toBe(2);
    const sin = screen.getByText("Sin check-in");
    expect(sin.closest("tr")).toHaveTextContent("VDSQ-000700");
    expect(sin).toHaveAttribute("title", expect.stringMatching(/Aloha/));
  });

  it("la atrasada va en ámbar y la boleteada de más en rojo, sin botón", async () => {
    pintar();
    const atrasada = (await screen.findByText("VDSQ-000700")).closest("tr");
    expect(atrasada).toHaveClass("bg-amber-50");
    const revisar = screen.getByText("VDSQ-000701").closest("tr");
    expect(revisar).toHaveClass("bg-red-50");
    expect(
      screen.getByText(/Se arregla con una nota de crédito/),
    ).toBeInTheDocument();
  });

  it("§9.78: recepción solicita la factura de una cabaña marcada, con el medio y el correo", async () => {
    pintar(true);
    await screen.findByText("VDSQ-000623");
    const factura = screen.getByRole("button", { name: "Solicitar factura" });
    expect(factura).toBeDisabled();
    fireEvent.click(screen.getByRole("checkbox", { name: "Marcar Cabaña 4" }));
    fireEvent.click(factura);
    expect(
      screen.getByRole("button", { name: "Solicitar factura por $100.000" }),
    ).toBeDisabled();
    expect(
      screen.getByDisplayValue("felipe@valledelsolquillon.cl"),
    ).toBeInTheDocument();
  });

  it("§9.78: recepción no ve «Ya está facturado»", async () => {
    pintar(true);
    await screen.findByText("VDSQ-000623");
    expect(
      screen.queryByRole("button", { name: "Ya está facturado" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /DTE/ })).toBeNull();
  });

  it("§9.78: la fila lleva «Ya está facturado» (sin «Emitir DTE») y saca la reserva tras confirmar", async () => {
    vi.mocked(api.marcarYaBoleteada).mockResolvedValue(undefined as never);
    pintar(false);
    await screen.findByText("VDSQ-000623");
    expect(screen.queryByRole("button", { name: /DTE/ })).toBeNull();
    const botones = screen.getAllByRole("button", {
      name: "Ya está facturado",
    });
    expect(botones).toHaveLength(2);
    fireEvent.click(botones[0]);
    fireEvent.click(
      within(screen.getByText("VDSQ-000623").closest("tr")!).getByRole(
        "button",
        { name: "Ya está facturado" },
      ),
    );
    await waitFor(() =>
      expect(api.marcarYaBoleteada).toHaveBeenCalledWith(
        "01a22cba-4f28-73ae-bc13-8cb3accfcd2a",
      ),
    );
  });

  it("§9.78: la factura va de a una desde arriba y pide el RUT", async () => {
    pintar(false);
    await screen.findByText("VDSQ-000623");
    const factura = screen.getByRole("button", { name: "Emitir factura" });
    fireEvent.click(screen.getByRole("checkbox", { name: "Marcar Cabaña 4" }));
    fireEvent.click(screen.getByText("VDSQ-000700"));
    expect(factura).toBeDisabled();
    fireEvent.click(screen.getByText("VDSQ-000700"));
    fireEvent.click(factura);
    expect(
      screen.getByRole("button", { name: "Emitir factura por $100.000" }),
    ).toBeDisabled();
    expect(screen.getByText(/escribe el RUT/)).toBeInTheDocument();
  });

  it("§9.77: se marcan varias (casilla o fila) y «Emitir seleccionadas» abre la tanda; la de «Revisar» no se marca", async () => {
    pintar(false);
    await screen.findByText("VDSQ-000623");
    const boton = screen.getByRole("button", { name: /Emitir seleccionadas/ });
    expect(boton).toBeDisabled();
    expect(screen.getAllByRole("checkbox")).toHaveLength(3); // todas + 2
    fireEvent.click(screen.getByRole("checkbox", { name: "Marcar Cabaña 4" }));
    fireEvent.click(screen.getByText("VDSQ-000700"));
    fireEvent.click(
      screen.getByRole("button", { name: "Emitir seleccionadas (2)" }),
    );
    expect(screen.getByText("¿Emitir 0 boletas por $0?")).toBeInTheDocument();
    expect(api.boletearReserva).not.toHaveBeenCalled();
  });

  it("§9.77: recepción ve «Solicitar seleccionadas»", async () => {
    pintar(true);
    await screen.findByText("VDSQ-000623");
    expect(
      screen.getByRole("button", { name: /Solicitar seleccionadas/ }),
    ).toBeInTheDocument();
  });
});
