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
import { afterEach, describe, expect, it, vi } from "vitest";
import * as api from "../../services/aloha.service";
import type { CierresDeLaCotizacion } from "../../services/aloha.service";
import CerrarCabanasEnAloha from "./CerrarCabanasEnAloha";

// CERRAR CABAÑAS EN ALOHA (doc 26 §5.4): el caso de la maqueta, la C-447
// con 40 personas la noche del 14-12.

vi.mock("../../services/aloha.service", () => ({
  getCierresDeCabanas: vi.fn(),
  getCabanasLibres: vi.fn(),
  cerrarCabanas: vi.fn(),
  deshacerCierres: vi.fn(),
}));
vi.mock("../../components/toast/Toast", () => ({
  toast: { error: vi.fn(), success: vi.fn(), warn: vi.fn() },
}));

const base: CierresDeLaCotizacion = {
  conectado: true,
  cotizacion: { id: "q", numero: 447, cliente: "Club Flor de Vida" },
  propuesta: {
    llegada: "2026-12-14",
    salida: "2026-12-15",
    noches: 1,
    personas: 40,
  },
  tipos: [
    {
      unit_id: "u2",
      nombre: "Cabaña para 2 Personas",
      capacidad: 2,
      libres: 2,
    },
    {
      unit_id: "u4",
      nombre: "Cabaña para 4 personas",
      capacidad: 4,
      libres: 6,
    },
    {
      unit_id: "u6",
      nombre: "Cabaña para 6 personas",
      capacidad: 6,
      libres: 6,
    },
  ],
  sugerencia: { u6: 6, u4: 1, u2: 0 },
  cierres: [],
};

const pintar = (onListo = vi.fn(), alAceptar = false) => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <CerrarCabanasEnAloha
        quotationId="q"
        onListo={onListo}
        alAceptar={alAceptar}
      />
    </QueryClientProvider>,
  );
  return onListo;
};

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("Cerrar cabañas en Aloha", () => {
  it("propone las cabañas y cuenta las camas contra las personas", async () => {
    vi.mocked(api.getCierresDeCabanas).mockResolvedValue(base);
    pintar();
    expect(await screen.findByText("Cerrar 7 cabañas")).toBeInTheDocument();
    expect(screen.getByText("40 de 40 personas")).toBeInTheDocument();
    expect(screen.getByText(/Alcanza para todos/)).toBeInTheDocument();
  });

  it("al confirmar manda las noches y las cantidades", async () => {
    vi.mocked(api.getCierresDeCabanas).mockResolvedValue(base);
    vi.mocked(api.cerrarCabanas).mockResolvedValue({
      cerradas: ["a"],
      aviso: null,
    });
    const onListo = pintar();
    fireEvent.click(await screen.findByText("Cerrar 7 cabañas"));
    await waitFor(() => expect(onListo).toHaveBeenCalled());
    expect(api.cerrarCabanas).toHaveBeenCalledWith(
      "q",
      expect.objectContaining({
        llegada: "2026-12-14",
        salida: "2026-12-15",
        cantidades: expect.arrayContaining([
          { unit_id: "u6", cantidad: 6 },
          { unit_id: "u4", cantidad: 1 },
        ]),
      }),
    );
  });

  it("sin alojamiento o sin Aloha, sigue de largo sin mostrar nada", async () => {
    vi.mocked(api.getCierresDeCabanas).mockResolvedValue({
      ...base,
      propuesta: null,
    });
    const onListo = pintar();
    await waitFor(() => expect(onListo).toHaveBeenCalled());
    expect(screen.queryByText(/Cerrar/)).not.toBeInTheDocument();
  });

  it("si ya están cerradas, las muestra y deja liberarlas", async () => {
    vi.mocked(api.getCierresDeCabanas).mockResolvedValue({
      ...base,
      cierres: [
        {
          id: 1,
          unit_id: "u6",
          tipo: "Cabaña para 6 personas",
          llegada: "2026-12-14",
          salida: "2026-12-15",
          aloha_reserva_id: "r",
          codigo: "VDSQ-000700",
          estado: "cerrada",
        },
      ],
    });
    pintar();
    expect(
      await screen.findByText("Cabañas cerradas en Aloha"),
    ).toBeInTheDocument();
    expect(screen.getByText("Liberar cabañas")).toBeInTheDocument();
  });

  it("sin alojamiento: al aceptar sigue de largo, a mano propone la noche", async () => {
    const sinAlojamiento = {
      ...base,
      desdeAlojamiento: false,
      propuesta: { ...base.propuesta!, personas: 30 },
    };
    vi.mocked(api.getCierresDeCabanas).mockResolvedValue(sinAlojamiento);
    const onListo = pintar(vi.fn(), true);
    await waitFor(() => expect(onListo).toHaveBeenCalled());
    cleanup();
    pintar();
    expect(await screen.findByText(/· 30 personas/)).toBeInTheDocument();
    expect(screen.queryByText(/alojadas/)).not.toBeInTheDocument();
    expect(screen.getByText("Cerrar 7 cabañas")).toBeInTheDocument();
  });

  it("al cambiar las fechas lee lo libre de nuevo y las manda", async () => {
    vi.mocked(api.getCierresDeCabanas).mockResolvedValue(base);
    vi.mocked(api.getCabanasLibres).mockResolvedValue([
      { ...base.tipos[2], libres: 1 },
    ]);
    vi.mocked(api.cerrarCabanas).mockResolvedValue({
      cerradas: ["a"],
      aviso: null,
    });
    pintar();
    const salida = await screen.findByLabelText("Salida");
    fireEvent.change(salida, { target: { value: "2026-12-16" } });
    await waitFor(() =>
      expect(api.getCabanasLibres).toHaveBeenCalledWith(
        "2026-12-14",
        "2026-12-16",
      ),
    );
    expect(await screen.findByText(/2 noches/)).toBeInTheDocument();
    fireEvent.click(await screen.findByText("Cerrar 1 cabañas"));
    await waitFor(() =>
      expect(api.cerrarCabanas).toHaveBeenCalledWith("q", {
        llegada: "2026-12-14",
        salida: "2026-12-16",
        cantidades: [{ unit_id: "u6", cantidad: 1 }],
      }),
    );
  });

  it("con cabañas cerradas deja agregar otras", async () => {
    vi.mocked(api.getCierresDeCabanas).mockResolvedValue({
      ...base,
      cierres: [
        {
          id: 1,
          unit_id: "u6",
          tipo: "Cabaña para 6 personas",
          llegada: "2026-12-14",
          salida: "2026-12-15",
          aloha_reserva_id: "r",
          codigo: "VDSQ-000700",
          estado: "cerrada",
        },
      ],
    });
    pintar();
    fireEvent.click(await screen.findByText("Agregar cabañas"));
    expect(
      await screen.findByText("Agregar cabañas en Aloha"),
    ).toBeInTheDocument();
    expect(screen.getByText(/estas se suman/)).toBeInTheDocument();
    expect(screen.getByText("Cerrar 0 cabañas")).toBeDisabled();
  });
});
