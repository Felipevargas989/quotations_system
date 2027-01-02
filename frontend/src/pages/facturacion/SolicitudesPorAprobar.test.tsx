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
import * as api from "../../services/solicitudes.service";
import type { Solicitud } from "../../services/solicitudes.service";
import SolicitudesPorAprobar from "./SolicitudesPorAprobar";

// «SOLICITUDES» (doc 19 §9.45): lo que mandó recepción, para aprobarlo y
// emitirlo o rechazarlo, con el aviso de dos iguales del mismo día.

vi.mock("../../services/solicitudes.service", () => ({
  getSolicitudes: vi.fn(),
  aprobarSolicitud: vi.fn(),
  rechazarSolicitud: vi.fn(),
}));
vi.mock("../../components/toast/Toast", () => ({
  toast: { error: vi.fn(), success: vi.fn(), warn: vi.fn() },
}));
vi.mock("../postventa/facturacion/CamposDelReceptor", () => ({
  default: ({
    onLlenar,
  }: {
    onLlenar: (r: { rut: string; razon_social: string }) => void;
  }) => (
    <button
      type="button"
      onClick={() =>
        onLlenar({ rut: "76123456-7", razon_social: "Viajes SpA" })
      }
    >
      Llenar con el RUT
    </button>
  ),
}));
vi.mock("../../components/FileViewLink", () => ({
  default: () => <span>Ver PDF</span>,
}));

const solicitud = (s: Partial<Solicitud>): Solicitud => ({
  id: 1,
  tipo: 39,
  estado: "pendiente",
  total: 60000,
  medio_de_pago: "efectivo",
  correo: "huesped@correo.cl",
  imprimir: false,
  para: "Cabaña 4",
  rut: null,
  lineas: [{ descripcion: "Cabaña 4 · Tinaja", cantidad: 2, monto: 60000 }],
  turno_de_caja_id: 7,
  solicitada_por_nombre: "Recepción",
  solicitada_por_cargo: "recepcion",
  created_at: "2026-11-09T15:00:00Z",
  resuelta_por_nombre: null,
  resuelta_en: null,
  motivo_rechazo: null,
  error: null,
  documento: null,
  igual_a: null,
  ...s,
});

beforeEach(() => {
  vi.mocked(api.getSolicitudes).mockResolvedValue({
    pendientes: 2,
    solicitudes: [
      solicitud({ id: 2, igual_a: 1 }),
      solicitud({ id: 1, created_at: "2026-11-09T14:00:00Z" }),
      solicitud({
        id: 3,
        estado: "rechazada",
        motivo_rechazo: "Ya boleteada",
        resuelta_por_nombre: "Camila",
      }),
    ],
  });
  vi.mocked(api.aprobarSolicitud).mockResolvedValue({
    solicitud: null,
    documento: {
      id: 900,
      tipo: 39,
      folio: 45010,
      estado: "emitido",
      total: 60000,
      ambiente: "produccion",
      pdf_path: null,
    },
    aviso: null,
  });
  vi.mocked(api.rechazarSolicitud).mockResolvedValue(
    solicitud({ estado: "rechazada" }),
  );
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const abrir = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <SolicitudesPorAprobar />
    </QueryClientProvider>,
  );

describe("las solicitudes de recepción (§9.45)", () => {
  it("por aprobar arriba, con el aviso de una igual, y las resueltas abajo", async () => {
    abrir();
    // La caja común de lo pendiente (09-12-2026): el título lo pone la franja.
    expect(
      await screen.findByPlaceholderText(/Buscar por cliente, RUT/),
    ).toBeInTheDocument();
    // §9.82: las mismas seis columnas arriba y abajo, y sin «Pago y correo».
    expect(
      screen.getAllByRole("columnheader", { name: "Cliente" }).length,
    ).toBe(2);
    expect(screen.queryByText("Pago y correo")).toBeNull();
    // El medio de pago va bajo el total.
    expect(screen.getAllByText("Efectivo").length).toBeGreaterThan(0);
    // La cabaña va una vez; abajo, lo vendido con su cantidad.
    expect(screen.getAllByText("2 × Tinaja").length).toBe(3);
    expect(screen.getByText(/Igual a otra de las/)).toBeInTheDocument();
    expect(screen.getByText("Resueltas")).toBeInTheDocument();
    expect(screen.getByText("Rechazada")).toBeInTheDocument();
    expect(screen.getByText("Ya boleteada")).toBeInTheDocument();
    expect(screen.getAllByText(/huesped@correo\.cl/).length).toBe(3);
  });

  it("§9.84: «Resueltas» lleva solo las rechazadas por repetida o con error; la aprobada y la de «Ya está facturado», no", async () => {
    vi.mocked(api.getSolicitudes).mockResolvedValue({
      pendientes: 0,
      solicitudes: [
        solicitud({ id: 5, estado: "aprobada", para: "Aprobada 5" }),
        solicitud({
          id: 6,
          estado: "rechazada",
          motivo_rechazo: "Ya está facturado",
          para: "Facturada 6",
        }),
        solicitud({
          id: 7,
          estado: "rechazada",
          motivo_rechazo: "Está repetida",
          para: "Repetida 7",
        }),
      ],
    });
    abrir();
    expect(await screen.findByText("Resueltas")).toBeInTheDocument();
    expect(screen.getByText("Está repetida")).toBeInTheDocument();
    expect(screen.queryByText("Ya está facturado")).toBeNull();
    expect(screen.queryByText("Aprobada")).toBeNull();
  });

  it("§9.84: la solicitud que vuelve de una nota de venta llega marcada", async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <SolicitudesPorAprobar marcar={1} />
      </QueryClientProvider>,
    );
    expect(
      await screen.findByRole("button", { name: /Emitir seleccionadas \(1\)/ }),
    ).toBeInTheDocument();
  });

  it("§9.80: se marcan y «Emitir seleccionadas» abre la misma ventana; salen tal como se pidieron", async () => {
    abrir();
    const boton = await screen.findByRole("button", {
      name: /Emitir seleccionadas/,
    });
    expect(boton).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Emitir" })).toBeNull();
    fireEvent.click(screen.getByRole("checkbox", { name: "Marcar todas" }));
    fireEvent.click(
      screen.getByRole("button", { name: "Emitir seleccionadas (2)" }),
    );
    expect(
      screen.getByText("¿Emitir 2 boletas por $120.000?"),
    ).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Sí, emitir 2 boletas" }),
    );
    await screen.findByText("Emitir seleccionadas: resultado");
    expect(vi.mocked(api.aprobarSolicitud).mock.calls.map((c) => c[0])).toEqual(
      [2, 1],
    );
  });

  it("§9.82: «No emitir» por fila pide el porqué de la lista corta y rechaza con ese motivo", async () => {
    abrir();
    await screen.findAllByRole("button", { name: "No emitir" });
    fireEvent.click(screen.getAllByRole("button", { name: "No emitir" })[1]);
    // Sin elegir el porqué, todavía no se puede confirmar.
    expect(screen.queryByRole("button", { name: /^Sí,/ })).toBeNull();
    for (const m of ["Ya está facturado", "Está repetida", "Tiene un error"])
      expect(screen.getByRole("radio", { name: m })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: "Está repetida" }));
    expect(
      screen.getByText("¿Rechazar? Recepción verá que estaba repetida."),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Sí, rechazar" }));
    await waitFor(() =>
      expect(api.rechazarSolicitud).toHaveBeenCalledWith(1, "Está repetida"),
    );
  });

  it("§9.92: «No emitir» rechaza todas las marcadas con el mismo motivo", async () => {
    abrir();
    fireEvent.click(
      await screen.findByRole("checkbox", { name: "Marcar todas" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "No emitir (2)" }));
    fireEvent.click(screen.getByRole("radio", { name: "Está repetida" }));
    expect(
      screen.getByText("¿Rechazar 2? Recepción verá que estaban repetidas."),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Sí, rechazar" }));
    await waitFor(() =>
      expect(vi.mocked(api.rechazarSolicitud).mock.calls).toEqual([
        [2, "Está repetida"],
        [1, "Está repetida"],
      ]),
    );
  });

  it("§9.71: en la pestaña de su origen, solo las de ahí, con el chip si mezcla", async () => {
    vi.mocked(api.getSolicitudes).mockResolvedValue({
      pendientes: 2,
      solicitudes: [
        solicitud({ id: 1, origen: "cabanas", mezcla: true }),
        solicitud({
          id: 2,
          origen: "recepcion",
          para: "Mostrador",
          lineas: [{ descripcion: "Ticket diario", cantidad: 1, monto: 15000 }],
        }),
      ],
    });
    render(
      <QueryClientProvider client={new QueryClient()}>
        <SolicitudesPorAprobar origen="recepcion" />
      </QueryClientProvider>,
    );
    expect(await screen.findByText(/Ticket diario/)).toBeInTheDocument();
    expect(screen.queryByText(/Tinaja/)).toBeNull();
    expect(screen.queryByText("También Recepción")).toBeNull();
    cleanup();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <SolicitudesPorAprobar origen="cabanas" />
      </QueryClientProvider>,
    );
    expect(await screen.findByText("También Recepción")).toBeInTheDocument();
    expect(screen.queryByText(/Ticket diario/)).toBeNull();
  });

  it("§9.81: al aprobar, la boleta pedida sale como factura y por transferencia, sin rechazarla", async () => {
    abrir();
    await screen.findAllByRole("button", { name: "No emitir" });
    fireEvent.click(screen.getByRole("checkbox", { name: "Marcar todas" }));
    fireEvent.click(
      screen.getByRole("button", { name: "Emitir seleccionadas (2)" }),
    );
    // Ya no sale fija: la fila se cambia ahí mismo.
    expect(screen.queryByText(/recházala y que la pida de nuevo/)).toBeNull();
    const fila = screen.getByTestId("tanda-2");
    fireEvent.click(within(fila).getByRole("button", { name: "Factura" }));
    expect(
      within(screen.getByTestId("tanda-2")).getByText(
        "Falta el RUT y la razón social",
      ),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Llenar con el RUT" }));
    fireEvent.click(
      within(
        within(screen.getByTestId("tanda-2")).getByRole("group", {
          name: /^Medio de/,
        }),
      ).getByRole("button"),
    );
    fireEvent.click(screen.getByRole("button", { name: /^Transferencia/ }));
    fireEvent.click(
      screen.getByRole("button", { name: "Sí, emitir 1 boleta y 1 factura" }),
    );
    await screen.findByText("Emitir seleccionadas: resultado");
    expect(vi.mocked(api.aprobarSolicitud)).toHaveBeenCalledWith(
      2,
      expect.objectContaining({
        tipo: 33,
        medio_de_pago: "transferencia",
        receptor: expect.objectContaining({
          rut: "76123456-7",
          razon_social: "Viajes SpA",
        }),
      }),
    );
    expect(vi.mocked(api.aprobarSolicitud)).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ tipo: 39, medio_de_pago: "efectivo" }),
    );
  });
});
