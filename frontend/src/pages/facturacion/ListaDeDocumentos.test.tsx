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
import type { DocumentoDeLaLista } from "../../services/documentosTributarios.service";
import * as almacen from "../../services/storage.service";
import * as notasDeVenta from "../../services/notasDeVenta.service";
import ListaDeDocumentos from "./ListaDeDocumentos";

// LA LISTA DE FACTURACIÓN COMO LA MAQUETA (doc 19 §9.22, sprint 2): el
// resumen sigue a los filtros, el buscador por N°, cliente o RUT, el tipo,
// el estado y el rango de fechas, y cada documento con sus acciones.

vi.mock("../../services/documentosTributarios.service", () => ({
  getListaDeFacturacion: vi.fn(),
  comprobarDocumento: vi.fn(),
  pedirPdfDelDocumento: vi.fn(),
  pedirXmlDelDocumento: vi.fn(),
}));
// §9.84: las notas de venta de «Emitidos».
vi.mock("../../services/notasDeVenta.service", () => ({
  getNotasDeVenta: vi.fn().mockResolvedValue([]),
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
vi.mock("./ProbarLaConexion", () => ({
  default: () => <p>probar la conexión</p>,
}));
// La nómina del SII (§9.27) tiene sus propias pruebas.
vi.mock("./NominaDelSii", () => ({ default: () => null }));
vi.mock("./FacturasAnteriores", () => ({ default: () => null }));
// Lo recibido (§9.28) tiene sus propias pruebas.
vi.mock("./RecibidosDelMes", () => ({
  default: () => <p>lo recibido del mes</p>,
}));
const d = vi.mocked(documentos);

const base: DocumentoDeLaLista = {
  id: 0,
  tipo: 33,
  folio: 0,
  fecha_emision: "2026-11-06",
  estado: "emitido",
  ambiente: "prueba",
  titulo: "",
  nombre: "",
  que_hace: null,
  reemplaza: null,
  cliente: null,
  total: 0,
  neto: 0,
  iva: 0,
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
  pdf_path: "c1/documentos-tributarios/x.pdf",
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
};

const DOCS: DocumentoDeLaLista[] = [
  {
    ...base,
    id: 20,
    folio: 20,
    titulo: "Factura 20",
    nombre: "Factura 20",
    cliente: "Compañía Cervecerías Unidas S.A.",
    rut: "90413000-1",
    neto: 100000,
    iva: 19000,
    total: 119000,
    cadena: {
      como: "rebajado",
      texto: "Rebajada",
      detalle: "−$11.900",
    },
    situacion: "rebajada",
    referencia: { tipo: "801", folio: "4500-112" },
    forma_de_pago: 2,
    vencimiento: "2026-12-06",
    plazo_dias: 30,
    acciones: { ...base.acciones, anular: true, rebajar: true },
    saldo: 107100,
    queda: { neto: 90000, iva: 17100, total: 107100 },
  },
  {
    ...base,
    id: 21,
    tipo: 61,
    folio: 3,
    titulo: "NC 3 · rebaja la 20",
    nombre: "NC 3",
    que_hace: "rebaja la 20",
    cliente: "Compañía Cervecerías Unidas S.A.",
    rut: "90413000-1",
    neto: -10000,
    iva: -1900,
    total: -11900,
    modifica_id: 20,
    cadena: { como: "vigente", texto: "Vigente", detalle: null },
    situacion: "nota",
  },
  {
    ...base,
    id: 22,
    tipo: 39,
    folio: 500,
    titulo: "Boleta 500",
    nombre: "Boleta 500",
    cliente: "Cabaña 4",
    neto: 21008,
    iva: 3992,
    total: 25000,
  },
  {
    ...base,
    id: 23,
    folio: null,
    fecha_emision: null,
    estado: "por_confirmar",
    titulo: "Factura s/n",
    nombre: "Factura s/n",
    cliente: "Constructora Cerro Negro SpA",
    rut: "77052981-6",
    neto: 42017,
    iva: 7983,
    total: 50000,
    cadena: { como: "vigente", texto: "Por confirmar", detalle: null },
    situacion: "por_confirmar",
    pdf_path: null,
    acciones: { ...base.acciones, comprobar: true },
  },
];

beforeEach(() => {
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
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const modificar = vi.fn();
const abrir = (conAjustes = false) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ListaDeDocumentos
        conAjustes={conAjustes}
        recien={22}
        onModificar={modificar}
      />
    </QueryClientProvider>,
  );

const elegir = (actual: string, opcion: string) => {
  fireEvent.click(screen.getByRole("button", { name: new RegExp(actual) }));
  fireEvent.click(screen.getByRole("button", { name: opcion }));
};

/** §9.68: de fábrica van las facturas con sus notas; «Ver todos» suma
 *  las boletas. */
const verTodosLosTipos = () => {
  fireEvent.click(screen.getByRole("button", { name: /Facturas \+3/ }));
  fireEvent.click(screen.getByRole("button", { name: "Ver todos" }));
};

const resumen = () =>
  screen.getByRole("region", { name: "Resumen" }).textContent ?? "";

describe("la lista de Facturación (§9.22)", () => {
  it("pide este mes al motor, y el resumen suma lo que se ve (lo por confirmar, aparte)", async () => {
    abrir();
    await screen.findByText("Factura 20");
    expect(d.getListaDeFacturacion).toHaveBeenCalledWith({
      desde: "2026-11-01",
      hasta: "2026-11-30",
    });
    // §9.68: de fábrica, sin las boletas.
    expect(resumen()).toContain("1 factura · 0 boletas · 1 nota");
    expect(screen.queryByText("Boleta 500")).not.toBeInTheDocument();
    verTodosLosTipos();
    expect(resumen()).toContain("$111.008");
    expect(resumen()).toContain("$21.092");
    expect(resumen()).toContain("$132.100");
    expect(resumen()).toContain("1 factura · 1 boleta · 1 nota");
    expect(resumen()).toMatch(/Por confirmar1/);

    fireEvent.click(screen.getByRole("button", { name: /Todos los tipos/ }));
    fireEvent.click(screen.getByRole("button", { name: /^Boletas/ }));
    expect(resumen()).toContain("$25.000");
    expect(resumen()).toContain("0 facturas · 1 boleta · 0 notas");
    expect(screen.queryByText("Factura 20")).not.toBeInTheDocument();
  });

  it("busca por N°, por cliente sin tildes y por RUT con puntos", async () => {
    abrir();
    await screen.findByText("Factura 20");
    verTodosLosTipos();
    const buscar = screen.getByPlaceholderText("Buscar por N° o cliente");
    fireEvent.change(buscar, { target: { value: "500" } });
    expect(screen.getByText("Boleta 500")).toBeInTheDocument();
    expect(screen.queryByText("Factura 20")).not.toBeInTheDocument();
    fireEvent.change(buscar, { target: { value: "compania cervecerias" } });
    expect(screen.getByText("Factura 20")).toBeInTheDocument();
    expect(screen.queryByText("Boleta 500")).not.toBeInTheDocument();
    fireEvent.change(buscar, { target: { value: "77.052.981" } });
    expect(screen.getByText("Factura s/n")).toBeInTheDocument();
    expect(screen.queryByText("Factura 20")).not.toBeInTheDocument();
  });

  it("cada uno con su estado, su condición de pago, su OC y sus notas debajo", async () => {
    abrir();
    await screen.findByText("Factura 20");
    verTodosLosTipos();
    // El chip en una palabra; abajo, la condición de pago (§9.42: lo
    // rebajado ya no va ahí, se ve en los montos).
    expect(screen.getByText("Rebajada")).toBeInTheDocument();
    expect(
      screen.getByText("Crédito 30 días · vence 06-12"),
    ).toBeInTheDocument();
    expect(screen.queryByText(/−\$11\.900 ·/)).not.toBeInTheDocument();
    // §9.42: lo original tachado y abajo lo que le queda, sin tachar.
    const la20 = screen.getByText("Factura 20").closest("tr") as HTMLElement;
    expect(within(la20).getByText("$119.000")).toHaveClass("line-through");
    const queda = within(la20).getByText("$107.100");
    expect(queda).not.toHaveClass("line-through");
    expect(queda.closest("td")).not.toHaveClass("line-through");
    expect(within(la20).getByText("$90.000")).toBeInTheDocument();
    expect(within(la20).getByText("$17.100")).toBeInTheDocument();
    expect(screen.getByText("06-11-2026 · OC 4500-112")).toBeInTheDocument();
    // La NC va debajo de su factura; lo que hace, junto a la fecha.
    const filas = screen.getAllByRole("row").map((r) => r.textContent ?? "");
    const i = filas.findIndex((t) => t.includes("Factura 20"));
    expect(filas[i + 1]).toContain("└ NC 3");
    expect(screen.getByText("06-11-2026 · rebaja la 20")).toBeInTheDocument();
    expect(screen.getByText("−$11.900")).toBeInTheDocument();
    // Lo que espera «Comprobar», primero; sin PDF, sin ver ni descargar.
    expect(filas[1]).toContain("Factura s/n");
    expect(
      screen.getByRole("button", { name: "Comprobar" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Descargar el PDF de Factura s\/n/ }),
    ).toBeDisabled();
    // §9.33: el XML se pide a facturacion.cl con su botón, donde se puede.
    expect(
      screen.getByRole("button", { name: /Bajar el XML de Factura s\/n/ }),
    ).toBeDisabled();
    // «Anular o rebajar…» es un botón más de Acciones, sin texto debajo
    // (07-11), y abre la nota en su pantalla con la factura ya elegida.
    expect(screen.queryByText("Anular o rebajar…")).not.toBeInTheDocument();
    const anular = screen.getByRole("button", { name: "Anular o rebajar…" });
    expect(anular).toHaveAttribute("title", "Anular o rebajar…");
    expect(anular.parentElement).toContainElement(
      screen.getByRole("button", { name: "Descargar el PDF de Factura 20" }),
    );
    fireEvent.click(anular);
    expect(modificar).toHaveBeenCalledWith(expect.objectContaining({ id: 20 }));
    // El recién emitido, marcado.
    expect(screen.getByText("Boleta 500").closest("tr")).toHaveClass(
      "bg-green-50",
    );
  });

  it("el estado en una palabra y abajo lo que lo cambió, sin partirse (07-11)", async () => {
    const credito = {
      forma_de_pago: 2 as const,
      vencimiento: "2026-12-06",
      plazo_dias: 30,
    };
    d.getListaDeFacturacion.mockResolvedValueOnce({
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
      documentos: [
        { ...base, id: 1, folio: 1, nombre: "Factura 1", ...credito },
        {
          ...base,
          id: 2,
          folio: 2,
          nombre: "Factura 2",
          forma_de_pago: 1,
        },
        {
          ...base,
          id: 3,
          folio: 3,
          nombre: "Factura 3",
          ...credito,
          cadena: { como: "anulado", texto: "Anulada", detalle: "Por NC 9" },
          situacion: "anulada",
        },
        {
          ...base,
          id: 4,
          folio: 4,
          nombre: "Factura 4",
          ...credito,
          cadena: {
            como: "corregido",
            texto: "Vigente",
            detalle: "Corregida por NC 5",
          },
        },
      ],
    });
    abrir();
    await screen.findByText("Factura 1");
    // Vigente con su condición de pago; la anulada, solo la nota que la
    // anuló; la corregida vale entera, con la nota y el vencimiento.
    expect(
      screen.getByText("Crédito 30 días · vence 06-12"),
    ).toBeInTheDocument();
    expect(screen.getByText("Contado")).toBeInTheDocument();
    expect(screen.getByText("Anulada")).toBeInTheDocument();
    expect(screen.getByText("Por NC 9")).toBeInTheDocument();
    expect(
      screen.getByText("Corregida por NC 5 · vence 06-12"),
    ).toBeInTheDocument();
    expect(screen.getAllByText("Vigente")).toHaveLength(3);
    // El chip y la línea de abajo no se parten.
    expect(screen.getByText("Anulada")).toHaveClass("whitespace-nowrap");
    expect(screen.getByText("Por NC 9")).toHaveClass("whitespace-nowrap");
  });

  it("las notas con una sola sangría, y cada documento con sus notas en un bloque gris con la barra roja seguida (08-11, §9.42)", async () => {
    const lista = (documentos: DocumentoDeLaLista[]) => ({
      ambiente: "prueba" as const,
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
      documentos,
    });
    d.getListaDeFacturacion.mockResolvedValueOnce(
      lista([
        // La factura vuelve a estar vigente: la ND anuló la NC que la anulaba.
        { ...base, id: 1, folio: 1, nombre: "Factura 1" },
        {
          ...base,
          id: 2,
          tipo: 61,
          folio: 2,
          nombre: "NC 2",
          que_hace: "anula la 1",
          modifica_id: 1,
          cadena: { como: "anulado", texto: "Anulada", detalle: "Por ND 3" },
          situacion: "anulada",
        },
        {
          ...base,
          id: 3,
          tipo: 56,
          folio: 3,
          nombre: "ND 3",
          que_hace: "anula la NC 2",
          modifica_id: 2,
          situacion: "nota",
        },
        // La factura anulada y la NC que la anula.
        {
          ...base,
          id: 4,
          folio: 4,
          nombre: "Factura 4",
          cadena: { como: "anulado", texto: "Anulada", detalle: "Por NC 5" },
          situacion: "anulada",
        },
        {
          ...base,
          id: 5,
          tipo: 61,
          folio: 5,
          nombre: "NC 5",
          que_hace: "anula la 4",
          modifica_id: 4,
          situacion: "nota",
        },
        // Sin notas: fuera de todo bloque.
        { ...base, id: 6, folio: 6, nombre: "Factura 6" },
      ]),
    );
    abrir();
    const fila = async (nombre: string) =>
      (await screen.findByText(nombre)).closest("tr") as HTMLElement;
    const sangria = (tr: HTMLElement) =>
      (tr.querySelector("td") as HTMLElement).style.paddingLeft;
    // La ND que anula la NC va a la misma distancia que la NC: sin cascada.
    expect(sangria(await fila("NC 2"))).toBe("1.75rem");
    expect(sangria(await fila("ND 3"))).toBe("1.75rem");
    const orden = screen
      .getAllByRole("row")
      .map((r) => r.querySelector("td p")?.textContent ?? "")
      .filter(Boolean);
    expect(orden.indexOf("└ ND 3")).toBe(orden.indexOf("└ NC 2") + 1);
    // Anuladas, la NC 2 y la Factura 4.
    expect(await fila("NC 2")).toHaveAttribute("data-anulada");
    expect(await fila("Factura 4")).toHaveAttribute("data-anulada");
    expect(await fila("NC 5")).not.toHaveAttribute("data-anulada");
    expect(await fila("ND 3")).not.toHaveAttribute("data-anulada");
    expect(await fila("Factura 1")).not.toHaveAttribute("data-anulada");
    // Tachado, lo que no cuenta (§9.42, 09-11: *"vamos con la segunda"*): lo
    // anulado y la ND 3, que se cancela con la NC 2. La Factura 1 queda en
    // pie con su monto, y la NC 5 que anula una factura no se tacha.
    const total = async (nombre: string) =>
      (await fila(nombre)).querySelectorAll("td")[4];
    expect(await total("Factura 4")).toHaveClass("line-through");
    expect(await total("NC 2")).toHaveClass("line-through");
    expect(await total("ND 3")).toHaveClass("line-through");
    expect(await total("Factura 1")).not.toHaveClass("line-through");
    expect(await total("NC 5")).not.toHaveClass("line-through");
    // §9.42: toda la operación en un bloque gris, también la factura que
    // volvió a quedar vigente y la ND (antes quedaban fuera).
    for (const nombre of ["Factura 1", "NC 2", "ND 3", "Factura 4", "NC 5"])
      expect(await fila(nombre)).toHaveAttribute("data-grupo");
    expect(await fila("Factura 6")).not.toHaveAttribute("data-grupo");
    // La barra, seguida: en las notas sube y tapa la raya entre filas.
    const barra = async (nombre: string) =>
      (await fila(nombre)).querySelector("td") as HTMLElement;
    expect(await barra("Factura 1")).toHaveClass("before:top-0");
    expect(await barra("ND 3")).toHaveClass("before:-top-px");
    expect(await barra("Factura 6")).not.toHaveClass("before:bg-red-300");
  });

  it("la nota cuya factura quedó fuera de las fechas se muestra sola y cuenta en el resumen (§9.62, 30-11)", async () => {
    d.getListaDeFacturacion.mockResolvedValueOnce({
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
      documentos: [
        { ...base, id: 10, folio: 10, nombre: "Factura 10", total: 1000 },
        {
          ...base,
          id: 7,
          tipo: 61,
          folio: 7,
          nombre: "NC 7",
          que_hace: "anula la 377",
          // La 377 es de octubre: no vino con noviembre.
          modifica_id: 377,
          situacion: "nota",
          total: -500,
        },
      ],
    });
    abrir();
    expect(await screen.findByText("Factura 10")).toBeInTheDocument();
    expect(screen.getByText("NC 7")).toBeInTheDocument();
    expect(screen.getByText(/anula la 377/)).toBeInTheDocument();
    expect(resumen()).toContain("1 factura · 0 boletas · 1 nota");
  });

  it("con un motor de antes (sin el nombre ni el detalle), se ve como antes", async () => {
    const viejo = { ...base, nombre: undefined, que_hace: undefined };
    d.getListaDeFacturacion.mockResolvedValueOnce({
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
      documentos: [
        {
          ...viejo,
          id: 5,
          tipo: 61,
          folio: 5,
          titulo: "NC 5 · anula la 4",
          cadena: { como: "anulado", texto: "Anulada por ND 1" },
          situacion: "anulada",
        },
      ],
    });
    abrir();
    expect(await screen.findByText("NC 5 · anula la 4")).toBeInTheDocument();
    expect(screen.getByText("Anulada por ND 1")).toBeInTheDocument();
  });

  it("sin nada con esos filtros, «Limpiar los filtros» vuelve a todo", async () => {
    abrir();
    await screen.findByText("Factura 20");
    elegir("Todos los estados", "Anuladas");
    expect(
      screen.getByText(/No hay documentos con estos filtros/),
    ).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Limpiar los filtros" }),
    );
    expect(screen.getByText("Factura 20")).toBeInTheDocument();
  });

  it("con los filtros de la página: pide su rango y le avisa lo que cambia (08-11)", async () => {
    const onFiltros = vi.fn();
    const filtros = {
      q: "",
      tipos: [] as ("33" | "39" | "61" | "56")[],
      estado: "todos" as const,
      desde: "2026-10-01",
      hasta: "2026-11-30",
    };
    const { container } = render(
      <QueryClientProvider client={new QueryClient()}>
        <ListaDeDocumentos
          conAjustes={false}
          filtros={filtros}
          onFiltros={onFiltros}
          onModificar={modificar}
        />
      </QueryClientProvider>,
    );
    await screen.findByText("Factura 20");
    expect(d.getListaDeFacturacion).toHaveBeenCalledWith({
      desde: "2026-10-01",
      hasta: "2026-11-30",
    });
    const [desde] = container.querySelectorAll('input[type="date"]');
    fireEvent.change(desde, { target: { value: "2026-09-01" } });
    expect(onFiltros).toHaveBeenCalledWith({ ...filtros, desde: "2026-09-01" });
  });

  it("el rango de fechas va al motor; al revés no se pide", async () => {
    const { container } = abrir();
    await screen.findByText("Factura 20");
    const [desde, hasta] = container.querySelectorAll('input[type="date"]');
    fireEvent.change(desde, { target: { value: "2026-10-01" } });
    await waitFor(() =>
      expect(d.getListaDeFacturacion).toHaveBeenLastCalledWith({
        desde: "2026-10-01",
        hasta: "2026-11-30",
      }),
    );
    const llamadas = d.getListaDeFacturacion.mock.calls.length;
    fireEvent.change(hasta, { target: { value: "2026-09-01" } });
    expect(
      screen.getByText("La fecha «desde» va antes que «hasta»."),
    ).toBeInTheDocument();
    expect(d.getListaDeFacturacion.mock.calls.length).toBe(llamadas);
  });

  it("«Probar la conexión» ya no está en la lista (§9.78); «Recibidos» tampoco (§9.71)", async () => {
    abrir(true);
    await screen.findByText("Factura 20");
    expect(screen.queryByText("probar la conexión")).toBeNull();
    expect(screen.queryByRole("button", { name: "Recibidos" })).toBeNull();
    expect(screen.queryByText("lo recibido del mes")).toBeNull();
  });

  it("el PDF que no llegó se trae al pincharlo, y el XML se pide a facturacion.cl con su botón (§9.33)", async () => {
    const sinPdf: DocumentoDeLaLista = {
      ...base,
      id: 381,
      folio: 381,
      titulo: "Factura 381",
      nombre: "Factura 381",
      pdf_path: null,
      acciones: { ...base.acciones, pedirPdf: true, xml: true },
    };
    d.getListaDeFacturacion.mockResolvedValue({
      ambiente: "produccion",
      mes: "2026-11",
      desde: "2026-11-01",
      hasta: "2026-11-30",
      hoy: "2026-11-06",
      resumen: {
        facturado: 0,
        facturas: 1,
        boletas: 0,
        notas: 0,
        porConfirmar: 0,
      },
      documentos: [sinPdf],
    });
    d.pedirPdfDelDocumento.mockResolvedValue({
      pdf_path: "c1/documentos-tributarios/factura_381.pdf",
    });
    d.pedirXmlDelDocumento.mockResolvedValue({
      nombre: "factura_381.xml",
      base64: btoa("<DTE><Folio>381</Folio></DTE>"),
    });
    URL.createObjectURL = vi.fn(() => "blob:xml");
    URL.revokeObjectURL = vi.fn();
    abrir();
    // Sin el botón «Pedir el PDF»: el ícono de descargar lo trae.
    expect(
      await screen.findByRole("button", {
        name: /Descargar el PDF de Factura 381/,
      }),
    ).toBeEnabled();
    expect(screen.queryByText("Pedir el PDF")).not.toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: /Descargar el PDF de Factura 381/ }),
    );
    await waitFor(() =>
      expect(vi.mocked(almacen).descargarArchivo).toHaveBeenCalledWith(
        "c1/documentos-tributarios/factura_381.pdf",
        expect.stringContaining(".pdf"),
      ),
    );
    expect(d.pedirPdfDelDocumento).toHaveBeenCalledWith(381);
    // El XML, solo al pincharlo.
    expect(d.pedirXmlDelDocumento).not.toHaveBeenCalled();
    fireEvent.click(
      screen.getByRole("button", { name: /Bajar el XML de Factura 381/ }),
    );
    await waitFor(() =>
      expect(d.pedirXmlDelDocumento).toHaveBeenCalledWith(381),
    );
    expect(URL.createObjectURL).toHaveBeenCalled();
  });

  it("el PDF se baja como «F383_cliente_cotización_OC.pdf» (§9.35)", async () => {
    const conNombre: DocumentoDeLaLista = {
      ...base,
      id: 383,
      folio: 383,
      titulo: "Factura 383",
      nombre: "Factura 383",
      nombre_del_pdf: "F383_Municipalidad de Quillón_460_1213301-49-AG26",
      pdf_path: "c1/event-documents/ev-460/facturas/F383.pdf",
    };
    d.getListaDeFacturacion.mockResolvedValue({
      ambiente: "produccion",
      mes: "2026-11",
      desde: "2026-11-01",
      hasta: "2026-11-30",
      hoy: "2026-11-08",
      resumen: {
        facturado: 0,
        facturas: 1,
        boletas: 0,
        notas: 0,
        porConfirmar: 0,
      },
      documentos: [conNombre],
    });
    abrir();
    fireEvent.click(
      await screen.findByRole("button", {
        name: /Descargar el PDF de Factura 383/,
      }),
    );
    await waitFor(() =>
      expect(vi.mocked(almacen).descargarArchivo).toHaveBeenCalledWith(
        "c1/event-documents/ev-460/facturas/F383.pdf",
        "F383_Municipalidad de Quillón_460_1213301-49-AG26.pdf",
      ),
    );
  });

  it("«Ver» trae el PDF que falta y abre el visor en el mismo clic (§9.33)", async () => {
    // 08-11, en producción: el PDF de la NC 115 llegó, pero el visor no se
    // abría (la fila se refrescaba antes de saber que había que abrirlo).
    const sinPdf: DocumentoDeLaLista = {
      ...base,
      id: 115,
      folio: 115,
      tipo: 61,
      titulo: "NC 115",
      nombre: "NC 115",
      pdf_path: null,
      acciones: { ...base.acciones, pedirPdf: true },
    };
    const lista = (documentos: DocumentoDeLaLista[]) => ({
      ambiente: "produccion" as const,
      mes: "2026-11",
      desde: "2026-11-01",
      hasta: "2026-11-30",
      hoy: "2026-11-08",
      resumen: {
        facturado: 0,
        facturas: 0,
        boletas: 0,
        notas: 1,
        porConfirmar: 0,
      },
      documentos,
    });
    d.getListaDeFacturacion
      .mockResolvedValueOnce(lista([sinPdf]))
      .mockResolvedValue(
        lista([
          {
            ...sinPdf,
            pdf_path: "c1/documentos-tributarios/nota_de_credito_115.pdf",
          },
        ]),
      );
    d.pedirPdfDelDocumento.mockResolvedValue({
      pdf_path: "c1/documentos-tributarios/nota_de_credito_115.pdf",
    });
    vi.mocked(almacen).resolveStorageUrl.mockResolvedValue(
      "https://firmada/nota_de_credito_115.pdf",
    );
    abrir();
    fireEvent.click(await screen.findByRole("button", { name: "Ver NC 115" }));
    expect(await screen.findByText("NC 115.pdf")).toBeInTheDocument();
    expect(d.pedirPdfDelDocumento).toHaveBeenCalledWith(115);
    // Cerrado, no se vuelve a abrir solo.
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() =>
      expect(screen.queryByText("NC 115.pdf")).not.toBeInTheDocument(),
    );
  });
});
