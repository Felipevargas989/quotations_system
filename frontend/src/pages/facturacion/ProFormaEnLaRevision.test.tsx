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
import * as facturas from "../../services/facturas.service";
import * as revisar from "./revisarUnoParaLaMasiva";
import RevisionDeLaFacturacion from "./RevisionDeLaFacturacion";

// LA PRO FORMA EN LA REVISIÓN (doc 19 §9.63; Felipe, 02-12-2026: mandarle
// al cliente cómo va a quedar la factura antes de emitirla). Sale de lo que
// se está mirando —lo corregido incluido—, no emite nada, y va a la
// izquierda del pie: «Corregir», «Aprobar» y «Facturar» no se mueven.

vi.mock("../../services/facturas.service", () => ({
  emitirDte: vi.fn(),
  guardarAprobada: vi.fn().mockResolvedValue({}),
  quitarAprobada: vi.fn().mockResolvedValue(undefined),
  revisarDte: vi.fn(),
  proFormaDelDte: vi.fn(),
  guardarProFormaDelDte: vi.fn(),
}));
vi.mock("./revisarUnoParaLaMasiva", async (original) => ({
  ...(await original<typeof revisar>()),
  revisarUnoParaLaMasiva: vi.fn(),
}));
vi.mock("../../components/toast/Toast", () => ({
  toast: { success: vi.fn(), error: vi.fn(), warn: vi.fn() },
}));
vi.mock("./CorregirDte", () => ({
  default: ({
    onCambio,
  }: {
    onCambio: (r: {
      dte: revisar.RevisadoParaLaMasiva;
      listo: boolean;
    }) => void;
  }) => (
    <button
      type="button"
      onClick={() =>
        onCambio({
          dte: { tipo: 33, pedida: pedida("CORREGIDA SPA"), vista: VISTA },
          listo: true,
        })
      }
    >
      cambiar la razón social
    </button>
  ),
}));
// La descarga, sin navegar (jsdom no navega).
HTMLAnchorElement.prototype.click = vi.fn();

const f = vi.mocked(facturas);
const r = vi.mocked(revisar);

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const pedida = (razon: string): facturas.DtePedido => ({
  tipo: 33,
  orden_de_compra_id: null,
  receptor: {
    rut: "76123456-0",
    razon_social: razon,
    giro: "SERVICIOS",
    direccion: "Calle 1",
    comuna: "Quillón",
    ciudad: "Quillón",
    correo: null,
  },
  lineas: [
    {
      descripcion: "Almuerzo",
      descripcion_larga: null,
      cantidad: 5,
      precio: 119000,
    },
  ],
  referencias: [],
  pedir_siempre: [],
});

const VISTA: facturas.VistaPrevia = {
  ok: true,
  montos: { neto: 500000, exento: 0, iva: 95000, total: 595000 },
  lineas: [],
  observaciones: [],
  avisos: [],
  problemas: [],
  faltan: [],
  folio: 50,
  fecha: "2026-12-02",
  emisor: { nombre: null, rut: null },
  ambiente: "simulado",
};

const abrir = () => {
  r.revisarUnoParaLaMasiva.mockResolvedValue({
    tipo: 33,
    pedida: pedida("CLIENTE SPA"),
    vista: VISTA,
  });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RevisionDeLaFacturacion
        eventos={[
          {
            id: "ev-501",
            numero: 501,
            estado: "aceptada",
            tipoDeEvento: null,
            fecha: "2026-12-06",
            cliente: "Cliente 501",
            total: 595000,
            emitido: 0,
            queda: 595000,
            ocs: 0,
          } as never,
        ]}
        noLeidas={[]}
        onCerrar={() => {}}
        onEmitidos={() => {}}
      />
    </QueryClientProvider>,
  );
};

describe("La pro forma en la revisión", () => {
  it("baja el PDF de lo que se está revisando, sin emitir nada", async () => {
    f.proFormaDelDte.mockResolvedValue({
      pdf: new Blob(["%PDF"]),
      archivo: "Pro forma 501.pdf",
    });
    URL.createObjectURL = vi.fn(() => "blob:pro-forma");
    URL.revokeObjectURL = vi.fn();
    abrir();
    await screen.findByText("CLIENTE SPA");
    fireEvent.click(screen.getByRole("button", { name: /Pro forma/ }));
    await waitFor(() =>
      expect(f.proFormaDelDte).toHaveBeenCalledWith(
        "ev-501",
        pedida("CLIENTE SPA"),
      ),
    );
    expect(f.emitirDte).not.toHaveBeenCalled();
    expect(f.guardarAprobada).not.toHaveBeenCalled();
  });

  it("mientras se corrige, sale con lo corregido", async () => {
    f.proFormaDelDte.mockResolvedValue({
      pdf: new Blob(["%PDF"]),
      archivo: "Pro forma 501.pdf",
    });
    URL.createObjectURL = vi.fn(() => "blob:pro-forma");
    URL.revokeObjectURL = vi.fn();
    abrir();
    await screen.findByText("CLIENTE SPA");
    fireEvent.click(screen.getByRole("button", { name: /Corregir/ }));
    fireEvent.click(
      screen.getByRole("button", { name: "cambiar la razón social" }),
    );
    fireEvent.click(screen.getByRole("button", { name: /Pro forma/ }));
    await waitFor(() =>
      expect(f.proFormaDelDte).toHaveBeenCalledWith(
        "ev-501",
        expect.objectContaining({
          receptor: expect.objectContaining({ razon_social: "CORREGIDA SPA" }),
        }),
      ),
    );
  });

  it("«A Documentos» la deja en el evento y lo dice", async () => {
    f.guardarProFormaDelDte.mockResolvedValue({
      id: 9,
      file_name: "Pro forma · Factura · $595.000 · 02-12-2026",
      category: "otros",
    });
    abrir();
    await screen.findByText("CLIENTE SPA");
    fireEvent.click(
      screen.getByRole("button", {
        name: "Dejar la pro forma en Documentos del evento",
      }),
    );
    await waitFor(() =>
      expect(f.guardarProFormaDelDte).toHaveBeenCalledWith(
        "ev-501",
        pedida("CLIENTE SPA"),
      ),
    );
  });

  it("va aparte, a la izquierda: «Corregir», «Aprobar» y «Facturar» siguen juntos a la derecha", async () => {
    abrir();
    await screen.findByText("CLIENTE SPA");
    const proForma = screen.getByRole("button", { name: /Pro forma/ });
    const aprobar = screen.getByRole("button", { name: /Aprobar/ });
    const facturar = screen.getByRole("button", { name: /Facturar/ });
    const corregir = screen.getByRole("button", { name: /Corregir/ });
    // Los tres de siempre comparten su grupo; la pro forma no está en él.
    expect(aprobar.parentElement).toBe(facturar.parentElement);
    expect(corregir.parentElement).toBe(facturar.parentElement);
    expect(facturar.parentElement).not.toContainElement(proForma);
  });
});
