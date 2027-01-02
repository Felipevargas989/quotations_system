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
import CajaPage from "./CajaPage";
import FacturacionPage from "./FacturacionPage";

// LA SECCIÓN «FACTURACIÓN» (doc 19 §9.21, 06-11). Arriba «Nuevo documento»
// con lo que cada uno puede emitir; abajo el detalle. Ya no están «Boleta
// suelta», «Por boletear» ni «Emitidas hoy». Desde el 07-11 (§9.23) todo
// se factura acá: recepción, la boleta y la factura del tarifario;
// operaciones, además los eventos («Facturar eventos») y «Documentos».

let rol = "recepcion";
// Los permisos por cargo (doc 22 §7): sin lista propia, los de fábrica.
let permisos: string[] | null = null;
vi.mock("../../contexts/AuthContext", async () => {
  const { permisosDe } = await import("../../constants/permissions");
  return {
    useAuth: () => ({
      userRole: rol,
      permisos: permisosDe(rol as never, permisos),
    }),
  };
});
vi.mock("../boletas/consultas", () => ({
  LLAVE_HOY: ["boletas", "emitidas-hoy"],
  useEmitidasHoy: () => ({
    data: { ambiente: "simulado", fecha: "2026-11-06", boletas: [] },
  }),
}));
vi.mock("./ListaDeDocumentos", () => ({
  default: ({
    filtros,
    onFiltros,
    onModificar,
  }: {
    filtros?: { desde: string };
    onFiltros?: (f: never) => void;
    onModificar: (d: never) => void;
  }) => (
    <div>
      <p>lista de documentos</p>
      <p>desde {filtros?.desde}</p>
      <button
        type="button"
        onClick={() =>
          onFiltros?.({ ...filtros, desde: "2026-10-01" } as never)
        }
      >
        a octubre
      </button>
      <button
        type="button"
        onClick={() => onModificar({ id: 10, tipo: 33 } as never)}
      >
        anular la 377
      </button>
    </div>
  ),
}));
vi.mock("../boletas/TarifarioDeBoletas", () => ({
  default: () => <p>el tarifario</p>,
}));
// Cada documento trae su cabecera: el título y «← Documentos».
vi.mock("./BoletaNueva", () => ({
  default: ({ onVolver }: { onVolver: () => void }) => (
    <div>
      <p>la boleta</p>
      <h1>Nueva boleta electrónica</h1>
      <button type="button" onClick={onVolver}>
        {" "}
        Documentos
      </button>
    </div>
  ),
}));
vi.mock("./consultas", () => ({
  usePorFacturar: (activa: boolean) => ({
    data: activa
      ? {
          ambiente: "simulado",
          desde: "2026-08-08",
          eventos: [
            { id: "a", fecha: "2026-10-01", queda: 100 },
            { id: "b", fecha: "2099-03-04", queda: 900 },
          ],
        }
      : undefined,
  }),
}));
vi.mock("./CajaDeRecepcion", () => ({
  default: () => <p>La caja de recepción</p>,
}));
vi.mock("./LoVendido", () => ({
  default: () => <p>La tabla de lo vendido</p>,
}));
vi.mock("./Pulseras", () => ({
  default: () => <p>Las pulseras</p>,
}));
vi.mock("./CierresDeCaja", () => ({
  default: () => <p>Los cierres de la caja</p>,
}));
vi.mock("./PorFacturar", () => ({
  default: () => <p>los eventos por facturar</p>,
}));
vi.mock("../../components/FileViewLink", () => ({
  default: () => <span>Ver</span>,
}));
vi.mock("./FacturaNueva", () => ({
  default: () => <p>la factura nueva</p>,
}));
// §9.71: dos de cabañas y una de recepción esperando, y una ya emitida.
const ESPERAN = [
  { id: 1, estado: "pendiente", origen: "cabanas" },
  { id: 2, estado: "pendiente", origen: "cabanas" },
  { id: 3, estado: "pendiente", origen: "recepcion" },
  { id: 4, estado: "aprobada", origen: "recepcion" },
];
vi.mock("../../services/solicitudes.service", () => ({
  solicitarBoleta: vi.fn(),
  solicitarFactura: vi.fn(),
  getSolicitudesDelTurno: vi.fn().mockResolvedValue({ solicitudes: [] }),
  getSolicitudes: vi.fn(() =>
    Promise.resolve({ pendientes: 3, solicitudes: ESPERAN }),
  ),
}));
vi.mock("./SolicitudesPorAprobar", () => ({
  default: ({ origen }: { origen?: string }) => (
    <p>Las solicitudes por aprobar de {origen}</p>
  ),
}));
vi.mock("../../services/aloha.service", () => ({ boletearReserva: vi.fn() }));
vi.mock("./cobros", () => ({ LLAVE_COBROS: ["cobros"] }));
vi.mock("./cabanas", () => ({
  useCabanasPorBoletear: (activa: boolean) => ({
    data: activa
      ? { reservas: [{ por_boletear: 5000, revisar: false }] }
      : undefined,
  }),
}));
vi.mock("./PantallaDeCabanas", () => ({
  default: ({
    solicita,
    solicitudes = [],
  }: {
    solicita: boolean;
    solicitudes?: unknown[];
  }) => (
    <p>
      Los tres bloques, {solicita ? "solicita" : "emite"}, con{" "}
      {solicitudes.length} solicitudes
    </p>
  ),
}));
vi.mock("./RecibidosDelMes", () => ({
  default: () => <p>Lo recibido del mes</p>,
}));
vi.mock("./NotaNueva", () => ({
  default: ({ tipo, onVolver }: { tipo: string; onVolver: () => void }) => (
    <div>
      <p>la nota: {tipo}</p>
      <button type="button" onClick={onVolver}>
        volver de la nota
      </button>
    </div>
  ),
}));

const abrir = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <FacturacionPage />
    </QueryClientProvider>,
  );

// §9.71: las pestañas (sin el número ámbar): los orígenes. Caja y Pulseras,
// en su pantalla (doc 29 §7).
const pestanas = () =>
  screen
    .queryAllByRole("tab")
    .map((b) => b.textContent?.replace(/\d+$/, "") ?? "");
const numero = (pestana: string) =>
  screen
    .getByRole("tab", { name: new RegExp(`^${pestana}`) })
    .querySelector('[title="Pendientes"]')?.textContent ?? null;

afterEach(() => {
  cleanup();
  rol = "recepcion";
  permisos = null;
});

describe("la sección Facturación", () => {
  it("las fechas de la lista quedan al ir a anular y volver (Felipe, 08-11: «me borra los filtros de fecha»)", () => {
    rol = "administrador";
    abrir();
    fireEvent.click(screen.getByRole("button", { name: "a octubre" }));
    expect(screen.getByText("desde 2026-10-01")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "anular la 377" }));
    expect(screen.getByText("la nota: nota_credito")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "volver de la nota" }));
    expect(screen.getByText("desde 2026-10-01")).toBeInTheDocument();
  });

  it("§9.72: «Pulseras» va con su permiso (facturacion_vendido), en la caja, y «Lo vendido» salió", () => {
    rol = "administrador";
    permisos = ["facturacion_documentos", "facturacion_vendido"];
    abrir();
    expect(pestanas()).toEqual(["Eventos", "Cabañas", "Recepción", "Todo"]);
    fireEvent.click(screen.getByRole("tab", { name: /^Todo/ }));
    expect(screen.getByText("lista de documentos")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Ver lo vendido" })).toBeNull();
    expect(screen.queryByText("La tabla de lo vendido")).toBeNull();
    // Con solo Pulseras, la pantalla de la caja va directo, sin pestañas.
    cleanup();
    permisos = ["facturacion_vendido"];
    render(<CajaPage />);
    expect(pestanas()).toEqual([]);
    expect(screen.getByText("Las pulseras")).toBeInTheDocument();
    expect(screen.queryByText("La caja de recepción")).toBeNull();
  });

  it("recepción: Cabañas en tres bloques (doc 26 §7.1); «Nuevo DTE» con la boleta y la factura", async () => {
    abrir();
    expect(pestanas()).toEqual(["Cabañas", "Recepción"]);
    expect(
      screen.getByText("Los tres bloques, solicita, con 0 solicitudes"),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Por boletear/ })).toBeNull();
    expect(screen.queryByText("lista de documentos")).toBeNull();
    expect(numero("Cabañas")).toBe("1");
    expect(screen.queryByText("Boleta suelta")).not.toBeInTheDocument();
    expect(screen.queryByText(/Emitidas hoy/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Nuevo DTE" }));
    expect(
      screen.getByRole("button", { name: "Factura electrónica" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Nota de crédito" }),
    ).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Boleta electrónica" }));
    expect(screen.getByText("la boleta")).toBeInTheDocument();
    expect(
      screen.getByText(/Modo simulado: .*Los documentos/),
    ).toBeInTheDocument();
  });

  it("operaciones: un solo nivel por origen, con lo pendiente arriba y lo emitido abajo (§9.71)", async () => {
    rol = "operaciones";
    abrir();
    expect(pestanas()).toEqual(["Eventos", "Cabañas", "Recepción", "Todo"]);
    // Ya no son pestañas.
    for (const fuera of ["Documentos", "Solicitudes", "Por facturar (1)"])
      expect(screen.queryByRole("tab", { name: fuera })).toBeNull();
    // Eventos: «Por facturar» arriba, plegado (§9.74), y los emitidos abajo.
    expect(screen.queryByText("los eventos por facturar")).toBeNull();
    // §9.95: el que viene va aparte y no cuenta como pendiente.
    expect(
      screen.getByRole("button", { name: /Próximos eventos: 1/ }),
    ).toHaveTextContent("$900");
    expect(screen.queryByRole("button", { name: /Eventos de hoy/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Por facturar: 1/ }));
    expect(screen.getByText("los eventos por facturar")).toBeInTheDocument();
    expect(screen.getByText("lista de documentos")).toBeInTheDocument();
    expect(numero("Eventos")).toBe("1");
    // El número cuenta lo pendiente: 1 por boletear + 2 solicitudes.
    await waitFor(() => expect(numero("Cabañas")).toBe("3"));
    expect(numero("Recepción")).toBe("1");
    fireEvent.click(screen.getByRole("tab", { name: /^Cabañas/ }));
    // Doc 26 §7.4: la misma pantalla que recepción, y lo solicitado adentro.
    expect(
      screen.getByText("Los tres bloques, emite, con 4 solicitudes"),
    ).toBeInTheDocument();
    expect(screen.queryByText(/por aprobar de cabanas/)).toBeNull();
    expect(screen.queryByText("los eventos por facturar")).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: /^Recepción/ }));
    fireEvent.click(screen.getByRole("button", { name: /Por aprobar: 1/ }));
    expect(
      screen.getByText("Las solicitudes por aprobar de recepcion"),
    ).toBeInTheDocument();
    expect(screen.getByText("lista de documentos")).toBeInTheDocument();
    // Todo: lo pendiente de cada origen, que lleva a su pestaña.
    fireEvent.click(screen.getByRole("tab", { name: /^Todo/ }));
    fireEvent.click(
      screen.getByRole("button", { name: /Recepción.*1 solicitudes/ }),
    );
    // De vuelta en la pestaña, la franja parte cerrada otra vez.
    expect(
      screen.queryByText("Las solicitudes por aprobar de recepcion"),
    ).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Por aprobar: 1/ }));
    expect(
      screen.getByText("Las solicitudes por aprobar de recepcion"),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Nuevo DTE" }));
    fireEvent.click(
      screen.getByRole("button", { name: "Factura electrónica" }),
    );
    expect(screen.getByText("la factura nueva")).toBeInTheDocument();
  });

  it("el administrador: sin Caja, sin Tarifario (se fue a Mi empresa) ni Recibidos (oculto), y «Nuevo documento» pregunta qué documento (§9.22, §9.72)", () => {
    rol = "administrador";
    abrir();
    expect(pestanas()).toEqual(["Eventos", "Cabañas", "Recepción", "Todo"]);
    for (const fuera of ["Tarifario", "Recibidos", "Caja", "Pulseras"])
      expect(screen.queryByRole("tab", { name: fuera })).toBeNull();
    expect(screen.queryByText("el tarifario")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Nuevo DTE" }));
    for (const t of [
      "Factura electrónica",
      "Boleta electrónica",
      "Nota de crédito",
      "Nota de débito",
    ])
      expect(screen.getByRole("button", { name: t })).toBeInTheDocument();
    // El documento se arma en su propia pantalla, y «← Documentos» vuelve.
    fireEvent.click(screen.getByRole("button", { name: "Boleta electrónica" }));
    expect(screen.getByText("Nueva boleta electrónica")).toBeInTheDocument();
    expect(pestanas()).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "Documentos" }));
    expect(screen.getByText("lista de documentos")).toBeInTheDocument();
  });

  it("Caja de recepción: la caja y las pulseras en su propia pantalla (doc 29 §7)", () => {
    rol = "administrador";
    permisos = ["caja_revision", "facturacion_vendido"];
    render(<CajaPage />);
    expect(pestanas()).toEqual(["Caja", "Pulseras"]);
    expect(screen.getByText("La caja de recepción")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Pulseras" }));
    expect(screen.getByText("Las pulseras")).toBeInTheDocument();
  });

  it("cada bloque con el permiso de antes: «Por facturar» con «Facturar eventos» y lo emitido con «Documentos» (§9.23)", () => {
    rol = "operaciones";
    permisos = ["facturacion_eventos"];
    abrir();
    expect(pestanas()).toEqual(["Eventos"]);
    fireEvent.click(screen.getByRole("button", { name: /Por facturar: 1/ }));
    expect(screen.getByText("los eventos por facturar")).toBeInTheDocument();
    expect(screen.queryByText("lista de documentos")).toBeNull();
    // Sin «Boletas y facturas del tarifario», no emite de cero.
    expect(screen.queryByRole("button", { name: "Nuevo DTE" })).toBeNull();
    cleanup();
    permisos = ["facturacion_documentos"];
    abrir();
    expect(pestanas()).toEqual(["Eventos", "Cabañas", "Recepción", "Todo"]);
    expect(screen.queryByRole("button", { name: /Por facturar/ })).toBeNull();
    expect(screen.getByText("lista de documentos")).toBeInTheDocument();
  });

  it("con los interruptores: lo emitido a recepción, sin el tarifario al administrador", () => {
    permisos = ["boletas", "facturacion_documentos"];
    abrir();
    expect(pestanas()).toContain("Todo");
    cleanup();
    rol = "administrador";
    permisos = ["boletas", "facturacion_documentos", "facturacion_notas"];
    abrir();
    expect(pestanas()).not.toContain("Tarifario");
  });

  it("las solicitudes van con «Aprobar y emitir solicitudes» (§9.45): operaciones sí, recepción no", async () => {
    rol = "operaciones";
    abrir();
    fireEvent.click(screen.getByRole("tab", { name: /^Recepción/ }));
    fireEvent.click(
      await screen.findByRole("button", { name: /Por aprobar: 1/ }),
    );
    expect(
      screen.getByText("Las solicitudes por aprobar de recepcion"),
    ).toBeInTheDocument();
    expect(screen.queryByText("Solicitar boleta")).toBeNull();
    cleanup();
    // Felipe, 09-12-2026: recepción ve la pestaña, pero para solicitar.
    rol = "recepcion";
    abrir();
    fireEvent.click(screen.getByRole("tab", { name: /^Recepción/ }));
    expect(screen.queryByText(/Las solicitudes por aprobar/)).toBeNull();
    expect(screen.queryByRole("button", { name: /Por aprobar/ })).toBeNull();
    expect(
      await screen.findByText("Aún no hay solicitudes en este turno."),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Solicitar factura/ }));
    expect(screen.getByText("la factura nueva")).toBeInTheDocument();
  });
});
