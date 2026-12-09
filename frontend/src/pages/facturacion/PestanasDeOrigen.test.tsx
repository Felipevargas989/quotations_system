// @vitest-environment jsdom
import { useState } from "react";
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
import * as documentos from "../../services/documentosTributarios.service";
import type { DocumentoDeLaLista } from "../../services/documentosTributarios.service";
import * as solicitudes from "../../services/solicitudes.service";
import type { Solicitud } from "../../services/solicitudes.service";
import ListaDeDocumentos from "./ListaDeDocumentos";
import type { Filtros } from "./filtrosDeLaLista";
import type { PestanaDeOrigen } from "./origenDeLaLista";

// §9.70 (09-12, sprint b): Eventos, Cabañas, Recepción y Todo con la misma
// lista (el origen lo manda el motor), y arriba de cada una «Por emitir».

vi.mock("../../services/documentosTributarios.service", () => ({
  getListaDeFacturacion: vi.fn(),
  comprobarDocumento: vi.fn(),
  pedirPdfDelDocumento: vi.fn(),
  pedirXmlDelDocumento: vi.fn(),
}));
vi.mock("../../services/solicitudes.service", () => ({
  getSolicitudes: vi.fn(),
  aprobarSolicitud: vi.fn(),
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
vi.mock("./ProbarLaConexion", () => ({ default: () => null }));
vi.mock("./NominaDelSii", () => ({ default: () => null }));
vi.mock("./RecibidosDelMes", () => ({ default: () => null }));

const d = vi.mocked(documentos);
const s = vi.mocked(solicitudes);

const base = {
  tipo: 33,
  fecha_emision: "2026-11-06",
  estado: "emitido",
  ambiente: "prueba",
  que_hace: null,
  reemplaza: null,
  cliente: null,
  total: 1000,
  neto: 840,
  iva: 160,
  numero: null,
  quotation_id: null,
  oc: null,
  modifica_id: null,
  cadena: { como: "vigente", texto: "Vigente", detalle: null },
  situacion: "vigente",
  rut: null,
  referencia: null,
  forma_de_pago: null,
  vencimiento: null,
  plazo_dias: null,
  pdf_path: null,
  error: null,
  acciones: {
    anular: false,
    rebajar: false,
    corregir: false,
    comprobar: false,
    pedirPdf: false,
  },
  saldo: null,
  plazos: null,
} as const;
const doc = (
  id: number,
  nombre: string,
  origen: DocumentoDeLaLista["origen"],
  tipo = 33,
) =>
  ({
    ...base,
    id,
    tipo,
    folio: id,
    nombre,
    titulo: nombre,
    origen,
  }) as unknown as DocumentoDeLaLista;

const DOCS = [
  doc(31, "Factura 31", "eventos"),
  doc(32, "Boleta 45034", "cabanas", 39),
  doc(33, "Boleta 45035", "recepcion", 39),
  doc(34, "Factura 376", "sin_origen"),
];

const solicitud = (
  id: number,
  origen: "cabanas" | "recepcion",
  descripcion: string,
  mezcla = false,
) =>
  ({
    id,
    tipo: 39,
    estado: "pendiente",
    total: 30000,
    para: null,
    lineas: [{ descripcion, cantidad: 1, monto: 30000 }],
    solicitada_por_nombre: "Recepción",
    created_at: "2026-11-06T15:00:00Z",
    origen,
    mezcla,
  }) as unknown as Solicitud;

function ConPestanas({ conSolicitudes = false }) {
  const [origen, setOrigen] = useState<PestanaDeOrigen>("eventos");
  const [f, setF] = useState<Filtros>({
    q: "",
    tipos: [],
    estado: "todos",
    atajo: "elegir",
    desde: "2026-11-01",
    hasta: "2026-11-30",
  });
  return (
    <ListaDeDocumentos
      conAjustes={false}
      filtros={f}
      onFiltros={setF}
      origen={origen}
      onOrigen={setOrigen}
      conSolicitudes={conSolicitudes}
      onModificar={vi.fn()}
    />
  );
}

const abrir = (conSolicitudes = false) => {
  d.getListaDeFacturacion.mockResolvedValue({
    ambiente: "prueba",
    mes: "2026-11",
    desde: "2026-11-01",
    hasta: "2026-11-30",
    hoy: "2026-11-06",
    resumen: {
      facturado: 0,
      facturas: 0,
      boletas: 0,
      notas: 0,
      porConfirmar: 0,
    },
    documentos: DOCS,
  });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ConPestanas conSolicitudes={conSolicitudes} />
    </QueryClientProvider>,
  );
};

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("Las pestañas por origen", () => {
  it("cada pestaña muestra lo suyo; Todo, todo con «Sin origen»", async () => {
    abrir();
    await screen.findByText("Factura 31");
    expect(screen.queryByText("Boleta 45034")).not.toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Todo\s*4/ })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: /Cabañas/ }));
    expect(screen.getByText("Boleta 45034")).toBeInTheDocument();
    expect(screen.queryByText("Boleta 45035")).not.toBeInTheDocument();
    expect(screen.queryByText("Factura 31")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: /Recepción/ }));
    expect(screen.getByText("Boleta 45035")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: /Todo/ }));
    expect(screen.getByText("Factura 376")).toBeInTheDocument();
    expect(screen.getByText("Sin origen")).toBeInTheDocument();
  });

  it("«Por emitir» trae las de su origen, con el chip si mezcla, y emite", async () => {
    s.getSolicitudes.mockResolvedValue({
      pendientes: 2,
      solicitudes: [
        solicitud(7, "cabanas", "Tinaja con tabla", true),
        solicitud(8, "recepcion", "Ticket diario"),
      ],
    });
    s.aprobarSolicitud.mockResolvedValue({
      solicitud: null,
      documento: {
        id: 99,
        tipo: 39,
        folio: 45040,
        estado: "emitido",
        total: 30000,
        ambiente: "prueba",
        pdf_path: null,
      },
      aviso: null,
    });
    abrir(true);
    await screen.findByText("Factura 31");
    // En Eventos no hay solicitudes: el bloque no se ve.
    expect(screen.queryByText(/Por emitir/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: /Cabañas/ }));
    await screen.findByText(/1 × Tinaja con tabla/);
    expect(screen.getByText("También Recepción")).toBeInTheDocument();
    expect(screen.queryByText(/Ticket diario/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Emitir" }));
    await waitFor(() => expect(s.aprobarSolicitud).toHaveBeenCalledWith(7));
  });
});
