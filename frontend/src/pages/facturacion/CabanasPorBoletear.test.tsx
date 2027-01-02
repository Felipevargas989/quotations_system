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
import * as api from "../../services/aloha.service";
import type { ReservaPorBoletear } from "../../services/aloha.service";
import { useCabanasPorBoletear } from "./cabanas";
import CabanasPorBoletear from "./CabanasPorBoletear";
import { juntar } from "./pendientesDeCabana";

// «CABAÑAS» (doc 26 §4): lo pagado en Aloha por boletear. El monto no se
// escribe; recepción elige el medio y el correo y manda la solicitud. Desde
// el 02-12-2026 (§5.6) aparece al check-in, con su chip.

vi.mock("../../services/solicitudes.service", () => ({
  aprobarSolicitud: vi.fn(),
  rechazarSolicitud: vi.fn(),
}));
vi.mock("../../services/cobros.service", () => ({ getCobros: vi.fn() }));
vi.mock("../../services/aloha.service", () => ({
  getPorBoletearAloha: vi.fn(),
  boletearReserva: vi.fn(),
  marcarYaBoleteada: vi.fn(),
  getContactoDeReserva: vi.fn(() =>
    Promise.resolve({ telefono: "+56911112222", correo: null }),
  ),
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

function Lista({ solicita }: { readonly solicita: boolean }) {
  const q = useCabanasPorBoletear(true);
  return (
    <CabanasPorBoletear
      solicita={solicita}
      filas={juntar(q.data?.reservas ?? [], [])}
    />
  );
}
const pintar = (solicita = true) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Lista solicita={solicita} />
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
    pintar(false);
    expect(await screen.findByText(/^VDSQ-000623/)).toBeInTheDocument();
    expect(screen.getAllByText("Cabaña 4")[0]).toHaveAttribute(
      "title",
      "Cabaña para 2 Personas",
    );
    expect(screen.getAllByText("18-12 al 20-12").length).toBe(3);
    expect(screen.getAllByText("$100.000").length).toBeGreaterThan(0);
    // Doc 26 §7.4: el estado, el mismo para todos los cargos.
    expect(screen.getAllByText("Falta boleta")).toHaveLength(2);
  });

  it("§9.82: sin correo, la línea chica del huésped trae el teléfono de Aloha", async () => {
    vi.mocked(api.getPorBoletearAloha).mockResolvedValue({
      conectado: true,
      reservas: [reserva({ correo: null })],
    });
    pintar(false);
    expect(await screen.findByText(/Tel\. \+56911112222/)).toBeInTheDocument();
    expect(api.getContactoDeReserva).toHaveBeenCalledWith(
      "01a22cba-4f28-73ae-bc13-8cb3accfcd2a",
    );
  });

  it("cada fila dice si hizo check-in o si pasó su llegada sin check-in", async () => {
    pintar(false);
    await screen.findByText(/^VDSQ-000623/);
    expect(screen.getAllByText("Check-in").length).toBe(2);
    expect(screen.getByText("Revisar").closest("tr")).toHaveTextContent(
      "VDSQ-000701",
    );
    const sin = screen.getByText("Sin check-in");
    expect(sin.closest("tr")).toHaveTextContent("VDSQ-000700");
    expect(sin).toHaveAttribute("title", expect.stringMatching(/Aloha/));
  });

  it("la atrasada va en ámbar y la boleteada de más en rojo, sin botón", async () => {
    pintar();
    const atrasada = (await screen.findByText(/^VDSQ-000700/)).closest("tr");
    expect(atrasada).toHaveClass("bg-amber-50");
    const revisar = screen.getByText(/^VDSQ-000701/).closest("tr");
    expect(revisar).toHaveClass("bg-red-50");
    expect(
      screen.getByText(/Se arregla con una nota de crédito/),
    ).toBeInTheDocument();
  });

  it("§9.78: recepción no ve «No emitir»", async () => {
    pintar(true);
    await screen.findByText(/^VDSQ-000623/);
    expect(
      screen.queryByRole("button", { name: "No emitir" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /DTE/ })).toBeNull();
  });

  it("§9.82: la fila lleva «No emitir» (sin «Emitir DTE»); con «Ya está facturado» saca la reserva tras confirmar", async () => {
    vi.mocked(api.marcarYaBoleteada).mockResolvedValue(undefined as never);
    pintar(false);
    await screen.findByText(/^VDSQ-000623/);
    expect(screen.queryByRole("button", { name: /DTE/ })).toBeNull();
    const botones = screen.getAllByRole("button", { name: "No emitir" });
    expect(botones).toHaveLength(2);
    fireEvent.click(botones[0]);
    // Un solo motivo: una sola pregunta, sin «¿Por qué?» (18-12-2026).
    expect(
      screen.getByText("¿Sacar de la lista porque ya está facturado?"),
    ).toBeInTheDocument();
    expect(screen.queryByRole("radio")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Sí, sacar" }));
    await waitFor(() =>
      expect(api.marcarYaBoleteada).toHaveBeenCalledWith(
        "01a22cba-4f28-73ae-bc13-8cb3accfcd2a",
      ),
    );
  });

  it("§9.92: «No emitir» saca todas las marcadas; recepción no lo ve", async () => {
    vi.mocked(api.marcarYaBoleteada).mockResolvedValue(undefined as never);
    pintar(false);
    await screen.findByText(/^VDSQ-000623/);
    fireEvent.click(screen.getByRole("checkbox", { name: "Marcar todas" }));
    fireEvent.click(screen.getByRole("button", { name: "No emitir (2)" }));
    fireEvent.click(screen.getByRole("button", { name: "Sí, sacar" }));
    await waitFor(() =>
      expect(
        vi.mocked(api.marcarYaBoleteada).mock.calls.map((c) => c[0]),
      ).toEqual(["01a22cba-4f28-73ae-bc13-8cb3accfcd2a", "otra"]),
    );
    cleanup();
    pintar(true);
    await screen.findByText(/^VDSQ-000623/);
    fireEvent.click(screen.getByRole("checkbox", { name: "Marcar todas" }));
    expect(screen.queryByRole("button", { name: /No emitir/ })).toBeNull();
  });

  it("§9.80: un solo botón arriba, «Emitir seleccionadas»; sin «Emitir factura»", async () => {
    pintar(false);
    await screen.findByText(/^VDSQ-000623/);
    expect(screen.queryByRole("button", { name: /Emitir factura/ })).toBeNull();
    expect(
      screen.queryByRole("button", { name: /Solicitar factura/ }),
    ).toBeNull();
  });

  it("§9.77: se marcan varias (casilla o fila) y «Emitir seleccionadas» abre la tanda; la de «Revisar» no se marca", async () => {
    pintar(false);
    await screen.findByText(/^VDSQ-000623/);
    const boton = screen.getByRole("button", { name: /Emitir seleccionadas/ });
    expect(boton).toBeDisabled();
    expect(screen.getAllByRole("checkbox")).toHaveLength(3); // todas + 2
    fireEvent.click(screen.getByRole("checkbox", { name: "Marcar Cabaña 4" }));
    fireEvent.click(screen.getByText(/^VDSQ-000700/));
    fireEvent.click(
      screen.getByRole("button", { name: "Emitir seleccionadas (2)" }),
    );
    expect(
      screen.getByText("¿Emitir 0 documentos por $0?"),
    ).toBeInTheDocument();
    expect(api.boletearReserva).not.toHaveBeenCalled();
  });

  it("§9.77: recepción ve «Solicitar seleccionadas»", async () => {
    pintar(true);
    await screen.findByText(/^VDSQ-000623/);
    expect(
      screen.getByRole("button", { name: /Solicitar seleccionadas/ }),
    ).toBeInTheDocument();
  });

  it("doc 26 §4.3: la reserva en dólares muestra US$ y pide los pesos para emitir", async () => {
    vi.mocked(api.getPorBoletearAloha).mockResolvedValue({
      conectado: true,
      reservas: [
        reserva({
          pagado: 126,
          por_boletear: 0,
          moneda: "USD",
          pagado_en_moneda: 126.36,
          pide_monto: true,
        }),
      ],
    });
    pintar(false);
    expect(await screen.findByText("US$126,36")).toBeInTheDocument();
    expect(screen.queryByText(/\$126(?!,)/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("checkbox", { name: "Marcar Cabaña 4" }));
    fireEvent.click(
      screen.getByRole("button", { name: "Emitir seleccionadas (1)" }),
    );
    expect(screen.getByText(/Falta el monto en pesos/)).toBeInTheDocument();
    fireEvent.change(
      screen.getByRole("textbox", { name: "Monto en pesos de Cabaña 4" }),
      { target: { value: "130000" } },
    );
    expect(screen.queryByText(/Falta el monto en pesos/)).toBeNull();
  });

  it("doc 26 §4.3: «Ya está facturado» de una en dólares también pide los pesos", async () => {
    vi.mocked(api.getPorBoletearAloha).mockResolvedValue({
      conectado: true,
      reservas: [
        reserva({ moneda: "USD", pagado_en_moneda: 126.36, pide_monto: true }),
      ],
    });
    vi.mocked(api.marcarYaBoleteada).mockResolvedValue(undefined as never);
    pintar(false);
    await screen.findByText(/^VDSQ-000623/);
    fireEvent.click(screen.getByRole("button", { name: "No emitir" }));
    fireEvent.click(screen.getByRole("button", { name: "Sí, sacar" }));
    expect(api.marcarYaBoleteada).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText(/Monto del documento/), {
      target: { value: "130000" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Sí, sacar" }));
    await waitFor(() =>
      expect(api.marcarYaBoleteada).toHaveBeenCalledWith(
        "01a22cba-4f28-73ae-bc13-8cb3accfcd2a",
        130000,
      ),
    );
  });
});
