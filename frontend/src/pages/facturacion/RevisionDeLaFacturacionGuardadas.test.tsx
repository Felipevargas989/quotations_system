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
import { afterEach, describe, expect, it, vi } from "vitest";
import { toast } from "../../components/toast/Toast";
import * as facturas from "../../services/facturas.service";
import * as revisar from "./revisarUnoParaLaMasiva";
import RevisionDeLaFacturacion from "./RevisionDeLaFacturacion";

// «FACTURAR SELECCIONADOS» (doc 19 §9.31; Felipe, 08-11: *"así puedo
// revisar una por una (…) con la flecha arriba con un botón de corregir y
// un botón de aprobar y luego al final pinchar el facturar todas"*).
// §9.81 (09-12-2026): vive en la ventana común «Emitir seleccionadas»: cada
// documento es una fila, «Revisar» abre bajo ella el documento con
// «Corregir» y «Aprobar», y «Sí, emitir…» emite las aprobadas.

vi.mock("../../services/facturas.service", () => ({
  emitirDte: vi.fn(),
  // §9.48: lo aprobado se guarda y lo guardado se revisa de nuevo al abrir.
  guardarAprobada: vi.fn().mockResolvedValue({}),
  quitarAprobada: vi.fn().mockResolvedValue(undefined),
  revisarDte: vi.fn(),
}));
vi.mock("./revisarUnoParaLaMasiva", async (original) => ({
  ...(await original<typeof revisar>()),
  revisarUnoParaLaMasiva: vi.fn(),
}));
vi.mock("../../components/toast/Toast", () => ({
  toast: { success: vi.fn(), error: vi.fn(), warn: vi.fn() },
}));
// «Corregir» abre el documento con casillas (§9.32, `CorregirDte`); acá,
// uno que lo deja corregido por $119.000 y listo para aprobar.
vi.mock("./CorregirDte", () => ({
  default: ({
    quotationId,
    onCambio,
  }: {
    quotationId: string;
    onCambio: (r: {
      dte: revisar.RevisadoParaLaMasiva;
      listo: boolean;
    }) => void;
  }) => (
    <>
      <button
        type="button"
        onClick={() =>
          onCambio({
            dte: {
              tipo: 33,
              pedida: { ...pedida("CORREGIDA SPA"), tipo: 33 },
              vista: { ...vista(true), montos: MONTOS_CORREGIDOS },
            },
            listo: true,
          })
        }
      >
        corregir {quotationId}
      </button>
      {/* Y uno que lo deja sin poder aprobarse (le falta el giro). */}
      <button
        type="button"
        onClick={() =>
          onCambio({
            dte: {
              tipo: 33,
              pedida: { ...pedida("CORREGIDA SPA"), tipo: 33 },
              vista: vista(false),
            },
            listo: false,
          })
        }
      >
        dejar sin giro {quotationId}
      </button>
    </>
  ),
}));
const f = vi.mocked(facturas);
const r = vi.mocked(revisar);

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  f.guardarAprobada.mockResolvedValue({} as facturas.FacturaAprobada);
  f.quitarAprobada.mockResolvedValue(undefined);
});

const MONTOS_CORREGIDOS = {
  neto: 100000,
  exento: 0,
  iva: 19000,
  total: 119000,
};

const evento = (numero: number, extra = {}) => ({
  id: `ev-${numero}`,
  numero,
  estado: "aceptada",
  tipoDeEvento: null,
  fecha: "2026-12-06",
  cliente: `Cliente ${numero}`,
  total: 595000,
  emitido: 0,
  queda: 595000,
  ocs: 0,
  ...extra,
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
  referencias: [{ tipo: "801", folio: "4500123", fecha: "2026-11-01" }],
  pedir_siempre: [],
});

const vista = (ok: boolean): facturas.VistaPrevia => ({
  ok,
  montos: { neto: 500000, exento: 0, iva: 95000, total: 595000 },
  lineas: [],
  observaciones: ["Cotización N° 501 · evento 06-12-2026"],
  avisos: [],
  problemas: [],
  faltan: ok ? [] : [{ campo: "giro", texto: "el giro" }],
  folio: 50,
  fecha: "2026-11-08",
  emisor: { nombre: null, rut: null },
  ambiente: "simulado",
});

const emitida = (folio: number) =>
  ({
    id: folio,
    tipo: 33,
    folio,
    estado: "emitido",
    ambiente: "simulado",
    total: 595000,
  }) as facturas.DocumentoTributario;

const abrir = (
  eventos: ReturnType<typeof evento>[],
  extra: Partial<Parameters<typeof RevisionDeLaFacturacion>[0]> = {},
) => {
  const onEmitidos = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RevisionDeLaFacturacion
        eventos={eventos}
        noLeidas={[]}
        onCerrar={() => {}}
        onEmitidos={onEmitidos}
        {...extra}
      />
    </QueryClientProvider>,
  );
  return onEmitidos;
};

/** La fila de un documento en la ventana (su clave: el evento, o
 *  evento:OC, o evento:OC:línea). */
const fila = (clave: string) => within(screen.getByTestId(`tanda-${clave}`));
/** El botón de la última celda: «Revisar», «Aprobada», «Armando…»… */
const botonDe = (clave: string) => fila(clave).getByRole("button");
/** Lo que se revisa bajo la fila abierta. */
const panel = () =>
  within(
    screen
      .getByRole("button", { name: /Pro forma/ })
      .closest(".space-y-3") as HTMLElement,
  );

describe("Lo aprobado queda guardado (§9.48, §9.60)", () => {
  // §9.48 (Felipe, 11-11: *"ya revisé y dejé la facturación hecha (…) la
  // próxima persona, cuando decida facturar, la factura está lista, llegar
  // y pinchar no más"*).
  const GUARDADA: facturas.FacturaAprobada = {
    quotation_id: "ev-501",
    oc_id: null,
    pedida: pedida("GUARDADA SPA"),
    aprobada_por_nombre: "Camila Soto",
    aprobada_en: "2026-11-10T15:00:00Z",
  };
  it("lo aprobado otro día abre ya aprobado, con quién lo aprobó, listo para facturar (§9.48)", async () => {
    r.revisarUnoParaLaMasiva.mockResolvedValue({
      tipo: 33,
      pedida: pedida("LO DE BELIA"),
      vista: vista(true),
    });
    f.revisarDte.mockResolvedValue(vista(true));
    f.emitirDte.mockResolvedValue(emitida(51));
    const onEmitidos = abrir([evento(501)], { aprobadas: [GUARDADA] });
    // El documento es el guardado, no lo que BelIA armaría hoy.
    expect(await screen.findAllByText("GUARDADA SPA")).toHaveLength(2);
    expect(screen.queryByText("LO DE BELIA")).toBeNull();
    // El motor lo revisó de nuevo con lo guardado.
    expect(f.revisarDte).toHaveBeenCalledWith("ev-501", GUARDADA.pedida);
    expect(botonDe("ev-501")).toHaveTextContent("Aprobada");
    expect(screen.getByText(/Camila Soto · 10 nov/)).toBeInTheDocument();
    expect(f.guardarAprobada).not.toHaveBeenCalled();
    expect(
      screen.getByRole("heading", { name: "¿Emitir 1 factura por $595.000?" }),
    ).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Sí, emitir 1 factura" }),
    );
    await waitFor(() => expect(onEmitidos).toHaveBeenCalled());
    expect(f.emitirDte).toHaveBeenCalledWith("ev-501", GUARDADA.pedida);
  });

  it("una guardada que ya no está lista vuelve sin aprobar y dice qué le falta (§9.48)", async () => {
    r.revisarUnoParaLaMasiva.mockResolvedValue({
      tipo: 33,
      pedida: pedida("LO DE BELIA"),
      vista: vista(true),
    });
    f.revisarDte.mockResolvedValue(vista(false));
    abrir([evento(501)], { aprobadas: [GUARDADA] });
    expect(await screen.findAllByText("GUARDADA SPA")).toHaveLength(2);
    expect(botonDe("ev-501")).toHaveTextContent("Revisar");
    expect(botonDe("ev-501")).toHaveAttribute("aria-expanded", "true");
    expect(
      screen.getByRole("button", { name: "Sí, emitir 0 documentos" }),
    ).toBeDisabled();
    expect(screen.getByRole("button", { name: "Aprobar" })).toBeDisabled();
    expect(
      screen.getByText("Falta el giro: corrígelo antes de aprobar"),
    ).toBeInTheDocument();
  });

  it("«Corregir» una guardada no la borra; aprobarla de nuevo guarda lo corregido (§9.48, §9.61)", async () => {
    r.revisarUnoParaLaMasiva.mockResolvedValue({
      tipo: 33,
      pedida: pedida("LO DE BELIA"),
      vista: vista(true),
    });
    f.revisarDte.mockResolvedValue(vista(true));
    abrir([evento(501)], { aprobadas: [GUARDADA] });
    await screen.findAllByText("GUARDADA SPA");
    fireEvent.click(screen.getByRole("button", { name: "Corregir" }));
    expect(f.quitarAprobada).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "corregir ev-501" }));
    fireEvent.click(screen.getByRole("button", { name: "Aprobar" }));
    expect(f.guardarAprobada).toHaveBeenCalledWith(
      "ev-501",
      null,
      expect.objectContaining({
        receptor: expect.objectContaining({ razon_social: "CORREGIDA SPA" }),
      }),
      "aprobada",
    );
  });

  // §9.61 (27-11, la línea 40 de la #407): «Corregir» y «Cancelar» dejan lo
  // guardado como estaba; «Listo» guarda lo corregido como armada.
  it("«Corregir» y «Cancelar» no tocan lo guardado; «Listo» deja lo corregido armado", async () => {
    r.revisarUnoParaLaMasiva.mockResolvedValue({
      tipo: 33,
      pedida: pedida("GUARDADA SPA"),
      vista: vista(true),
    });
    f.revisarDte.mockResolvedValue(vista(true));
    abrir([evento(501)], {
      aprobadas: [
        {
          ...GUARDADA,
          estado: "armada" as const,
          aprobada_por_nombre: "BelIA",
        },
      ],
    });
    await screen.findByText(/BelIA · /);
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Corregir" })).toBeEnabled(),
    );
    fireEvent.click(screen.getByRole("button", { name: "Corregir" }));
    // El «Cancelar» de la corrección, no el de la ventana.
    fireEvent.click(panel().getByRole("button", { name: "Cancelar" }));
    expect(f.quitarAprobada).not.toHaveBeenCalled();
    expect(f.guardarAprobada).not.toHaveBeenCalled();
    expect(screen.getByText("Armada")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Aprobar" })).toBeEnabled();

    fireEvent.click(screen.getByRole("button", { name: "Corregir" }));
    fireEvent.click(screen.getByRole("button", { name: "corregir ev-501" }));
    fireEvent.click(screen.getByRole("button", { name: "Listo" }));
    expect(f.quitarAprobada).not.toHaveBeenCalled();
    expect(f.guardarAprobada).toHaveBeenCalledWith(
      "ev-501",
      null,
      expect.objectContaining({
        receptor: expect.objectContaining({ razon_social: "CORREGIDA SPA" }),
      }),
      "armada",
    );
  });

  // §9.60 (Felipe, 25-11: *"por que dice que yo la aprobe?"* y *"el dejar
  // armada es un proceso interno (…) nosotros corregimos, aprobamos,
  // facturamos"*): la armada la deja el sistema; la ventana no la arma, no
  // la factura y la aprueba a nombre de quien aprueba.
  it("la armada por el sistema no se factura hasta aprobarla, y no hay botón para armar", async () => {
    f.revisarDte.mockResolvedValue(vista(true));
    r.revisarUnoParaLaMasiva.mockResolvedValue({
      tipo: 33,
      pedida: pedida("GUARDADA SPA"),
      vista: vista(true),
    });
    abrir([evento(501)], {
      aprobadas: [
        {
          ...GUARDADA,
          estado: "armada" as const,
          aprobada_por_nombre: "BelIA",
        },
      ],
    });
    await screen.findByText(/BelIA · /);
    expect(screen.getByText("Armada")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Dejar armada/ })).toBeNull();
    expect(
      screen.getByRole("button", { name: "Sí, emitir 0 documentos" }),
    ).toBeDisabled();
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Aprobar" })).toBeEnabled(),
    );
    fireEvent.click(screen.getByRole("button", { name: "Aprobar" }));
    expect(f.guardarAprobada).toHaveBeenCalledWith(
      "ev-501",
      null,
      expect.anything(),
      "aprobada",
    );
    expect(
      await screen.findByRole("button", { name: "Sí, emitir 1 factura" }),
    ).toBeEnabled();
    expect(botonDe("ev-501")).toHaveTextContent("Aprobada");
  });

  it("una guardada armada se abre armada, a nombre de quien la armó, y la ventana parte en ella", async () => {
    f.revisarDte.mockResolvedValue(vista(true));
    r.revisarUnoParaLaMasiva.mockResolvedValue({
      tipo: 33,
      pedida: pedida("GUARDADA SPA"),
      vista: vista(true),
    });
    abrir([evento(501)], {
      aprobadas: [
        {
          ...GUARDADA,
          estado: "armada" as const,
          aprobada_por_nombre: "BelIA",
        },
      ],
    });
    expect(await screen.findByText(/BelIA · /)).toBeInTheDocument();
    // La ventana parte con ella abierta: es la primera por aprobar.
    expect(botonDe("ev-501")).toHaveAttribute("aria-expanded", "true");
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Aprobar" })).toBeEnabled(),
    );
    expect(botonDe("ev-501")).toHaveTextContent("Revisar");
  });

  it("si la aprobación no se pudo guardar, lo dice y queda sin aprobar (§9.48)", async () => {
    r.revisarUnoParaLaMasiva.mockResolvedValue({
      tipo: 33,
      pedida: pedida("RAZON"),
      vista: vista(true),
    });
    f.guardarAprobada.mockRejectedValue(new Error("sin conexión"));
    abrir([evento(501)]);
    await screen.findAllByText("RAZON");
    fireEvent.click(screen.getByRole("button", { name: "Aprobar" }));
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "No se pudo guardar la aprobación del #501.",
      ),
    );
    expect(botonDe("ev-501")).toHaveTextContent("Revisar");
    expect(
      screen.getByRole("button", { name: "Sí, emitir 0 documentos" }),
    ).toBeDisabled();
  });
});
