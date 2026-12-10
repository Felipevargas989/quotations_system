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
// izquierda del pie: «Corregir» y «Aprobar» no se mueven. §9.81: el pie es
// el de lo que se revisa bajo la fila; «Facturar» ya no va ahí (es el
// «Sí, emitir…» de la ventana).

vi.mock("../../services/facturas.service", () => ({
  emitirDte: vi.fn(),
  guardarAprobada: vi.fn().mockResolvedValue({}),
  quitarAprobada: vi.fn().mockResolvedValue(undefined),
  revisarDte: vi.fn(),
  proFormaDelDte: vi.fn(),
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

const abrir = (onCerrar: () => void = () => {}) => {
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
        onCerrar={onCerrar}
        onEmitidos={() => {}}
      />
    </QueryClientProvider>,
  );
};

describe("La pro forma en la revisión", () => {
  it("abre el PDF de lo que se está revisando en su visor, sin emitir ni guardar nada", async () => {
    f.proFormaDelDte.mockResolvedValue({
      pdf: new Blob(["%PDF"]),
      archivo: "Pro forma 501.pdf",
    });
    URL.createObjectURL = vi.fn(() => "blob:pro-forma");
    URL.revokeObjectURL = vi.fn();
    const onCerrar = vi.fn();
    abrir(onCerrar);
    // La razón social sale en la fila y en el documento abierto.
    expect(await screen.findAllByText("CLIENTE SPA")).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: /Pro forma/ }));
    await waitFor(() =>
      expect(f.proFormaDelDte).toHaveBeenCalledWith(
        "ev-501",
        pedida("CLIENTE SPA"),
      ),
    );
    // Se ve en su visor, con «Descargar» por si se quiere mandar.
    expect(await screen.findByTitle("Pro forma")).toHaveAttribute(
      "src",
      "blob:pro-forma",
    );
    expect(screen.getByText("Pro forma 501.pdf")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Descargar/ })).toHaveAttribute(
      "download",
      "Pro forma 501.pdf",
    );
    expect(f.emitirDte).not.toHaveBeenCalled();
    expect(f.guardarAprobada).not.toHaveBeenCalled();
    // No hay botón para guardarla (Felipe, 02-12: *"solamente es para verla"*).
    expect(
      screen.queryByRole("button", { name: /Documentos/ }),
    ).not.toBeInTheDocument();
    // Escape cierra solo la pro forma: la revisión sigue abierta.
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() =>
      expect(screen.queryByTitle("Pro forma")).not.toBeInTheDocument(),
    );
    expect(onCerrar).not.toHaveBeenCalled();
    expect(screen.getAllByText("CLIENTE SPA")).toHaveLength(2);
    expect(
      screen.getByRole("button", { name: /Pro forma/ }),
    ).toBeInTheDocument();
  });

  it("mientras se corrige, sale con lo corregido", async () => {
    f.proFormaDelDte.mockResolvedValue({
      pdf: new Blob(["%PDF"]),
      archivo: "Pro forma 501.pdf",
    });
    URL.createObjectURL = vi.fn(() => "blob:pro-forma");
    URL.revokeObjectURL = vi.fn();
    abrir();
    await screen.findAllByText("CLIENTE SPA");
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

  it("va aparte, a la izquierda: «Corregir» y «Aprobar» siguen juntos a la derecha", async () => {
    abrir();
    await screen.findAllByText("CLIENTE SPA");
    const proForma = screen.getByRole("button", { name: /Pro forma/ });
    const aprobar = screen.getByRole("button", { name: /Aprobar/ });
    const corregir = screen.getByRole("button", { name: /Corregir/ });
    // Los de siempre comparten su grupo; la pro forma no está en él.
    expect(corregir.parentElement).toBe(aprobar.parentElement);
    expect(aprobar.parentElement).not.toContainElement(proForma);
    // §9.81: en lo que se revisa ya no hay «Facturar».
    expect(screen.queryByRole("button", { name: /Facturar/ })).toBeNull();
  });
});
