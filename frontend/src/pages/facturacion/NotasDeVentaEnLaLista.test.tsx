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
import * as documentos from "../../services/documentosTributarios.service";
import * as notasDeVenta from "../../services/notasDeVenta.service";
import { MemoryRouter } from "react-router-dom";
import ListaDeDocumentos from "./ListaDeDocumentos";

// LAS NOTAS DE VENTA EN «EMITIDOS» (doc 19 §9.84; Felipe, 11-12-2026,
// maqueta 2): lo marcado «No emitir» va como una fila más, sin neto ni
// IVA, sin sumar arriba, con «Ver», «Descargar» y «✓ Emitir» en el lugar
// del XML. Aparte de `ListaDeDocumentos.test.tsx` para que no pase las 800
// líneas.

vi.mock("../../services/documentosTributarios.service", () => ({
  getListaDeFacturacion: vi.fn(),
  comprobarDocumento: vi.fn(),
  pedirPdfDelDocumento: vi.fn(),
  pedirXmlDelDocumento: vi.fn(),
}));
vi.mock("../../services/notasDeVenta.service", () => ({
  getNotasDeVenta: vi.fn(),
  pdfDeLaNotaDeVenta: vi.fn(),
  emitirLaNotaDeVenta: vi.fn().mockResolvedValue({ ok: true }),
}));
vi.mock("../../contexts/AuthContext", () => ({
  useAuth: () => ({
    permisos: ["facturacion_eventos", "facturacion_documentos"],
    userRole: "administrador",
  }),
}));
vi.mock("../../services/storage.service", () => ({
  descargarArchivo: vi.fn(),
  resolveStorageUrl: vi.fn(),
}));
vi.mock("../../utils/dates", async (original) => ({
  ...(await original<typeof import("../../utils/dates")>()),
  hoyEnChile: () => "2026-11-06",
}));
vi.mock("../../components/toast/Toast", () => ({
  toast: { error: vi.fn(), success: vi.fn(), warn: vi.fn() },
}));

beforeEach(() => {
  vi.mocked(documentos).getListaDeFacturacion.mockResolvedValue({
    documentos: [],
    parientes: [],
  } as never);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const modificar = vi.fn();
const abrir = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <ListaDeDocumentos recien={null} onModificar={modificar} />
      </MemoryRouter>
    </QueryClientProvider>,
  );

const resumen = () =>
  screen.getByRole("region", { name: "Resumen" }).textContent ?? "";

describe("las notas de venta en «Emitidos» (§9.84)", () => {
  it("§9.84: lo marcado «No emitir» va como nota de venta, sin neto ni IVA ni sumar arriba, y «✓ Emitir» pregunta al lado", async () => {
    const nv = vi.mocked(notasDeVenta);
    nv.getNotasDeVenta.mockResolvedValue([
      {
        origen: "eventos",
        pestana: "eventos",
        id: "ev-688",
        fecha: "2026-11-03",
        que: "Evento #688 · Matrimonio",
        titulo: "Nota de venta · #688",
        detalle: "Matrimonio · OC 7781",
        cliente: "Joker Producciones",
        total: 3000000,
        marcado_por: "Felipe Vargas",
        marcado_en: "2026-11-04T15:00:00Z",
      },
    ]);
    const emitida = vi.fn();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <ListaDeDocumentos
            recien={null}
            origen="eventos"
            onModificar={modificar}
            onNotaEmitida={emitida}
          />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const fila = (await screen.findByText("Nota de venta · #688")).closest(
      "tr",
    ) as HTMLElement;
    expect(within(fila).getByText("$3.000.000")).toBeInTheDocument();
    expect(within(fila).getAllByText("—")).toHaveLength(2);
    expect(within(fila).getByText(/Felipe ·/)).toBeInTheDocument();
    // No suma en el resumen.
    expect(resumen()).not.toContain("$3.000.000");
    expect(nv.getNotasDeVenta).toHaveBeenCalledWith("2026-11-01", "2026-11-30");

    fireEvent.click(
      within(fila).getByRole("button", { name: "Emitir Nota de venta · #688" }),
    );
    expect(within(fila).getByText("¿Pasarla a emitir?")).toBeInTheDocument();
    expect(nv.emitirLaNotaDeVenta).not.toHaveBeenCalled();
    fireEvent.click(within(fila).getByRole("button", { name: "Sí" }));
    await waitFor(() =>
      expect(emitida).toHaveBeenCalledWith(
        expect.objectContaining({ id: "ev-688" }),
      ),
    );
    expect(nv.emitirLaNotaDeVenta).toHaveBeenCalledWith(
      expect.objectContaining({ origen: "eventos", id: "ev-688" }),
    );
  });

  it("§9.84: el tipo «Notas de venta» las muestra o las esconde", async () => {
    vi.mocked(notasDeVenta).getNotasDeVenta.mockResolvedValue([
      {
        origen: "cabanas",
        pestana: "cabanas",
        id: "r-1",
        fecha: "2026-11-06",
        que: "Cabaña 4",
        titulo: "Nota de venta · Cabaña 4",
        detalle: "2 noches",
        cliente: "María González",
        total: 180000,
        marcado_por: null,
        marcado_en: null,
      },
    ]);
    abrir();
    expect(
      await screen.findByText("Nota de venta · Cabaña 4"),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Facturas \+3/ }));
    fireEvent.click(screen.getByRole("button", { name: /^Notas de venta/ }));
    expect(
      screen.queryByText("Nota de venta · Cabaña 4"),
    ).not.toBeInTheDocument();
  });

  it("§9.84: el título abre el evento; si no volvería a «Por facturar», «✓ Emitir» va achurado con el porqué", async () => {
    vi.mocked(notasDeVenta).getNotasDeVenta.mockResolvedValue([
      {
        origen: "eventos",
        pestana: "eventos",
        id: "ev-301",
        fecha: "2026-11-03",
        que: "Evento #301",
        titulo: "Nota de venta · #301",
        detalle: "evento",
        cliente: "Cliente viejo",
        total: 500000,
        marcado_por: null,
        marcado_en: null,
        noVuelve:
          "«Por facturar» muestra los eventos de los últimos 90 días: este ya no volvería ahí.",
      },
    ]);
    abrir();
    const enlace = await screen.findByRole("link", {
      name: "Nota de venta · #301",
    });
    expect(enlace).toHaveAttribute("href", "/post-venta/ev-301");
    const boton = screen.getByRole("button", {
      name: /^Emitir Nota de venta · #301:/,
    });
    expect(boton).toBeDisabled();
    expect(boton.closest("[data-no-vuelve]")).toHaveAttribute(
      "title",
      expect.stringContaining("90 días"),
    );
  });
});
