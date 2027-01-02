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
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { toast } from "../../components/toast/Toast";
import PorFacturar from "./PorFacturar";

// «POR FACTURAR» (doc 19 §9.21): los eventos con algo por emitir. Lo
// facturado fuera de Eventia (§9.24): «Ya está facturado», abajo plegado, y
// «Devolver». Desde el 08-11 (§9.31): el buscador amplio, la fila solo con
// sus columnas y «Emitir seleccionadas», que abre la revisión.

let eventos: unknown[] = [];
let fuera: unknown[] = [];
let facturados: unknown[] = [];
let aprobadas: unknown[] = [];
// §9.65: «Ya está facturado» es del súper administrador; de partida, lo
// tiene quien prueba.
let permisos: string[] = ["facturacion_eventos", "facturacion_ya_facturado"];
vi.mock("../../contexts/AuthContext", () => ({
  useAuth: () => ({ permisos }),
}));
vi.mock("./consultas", () => ({
  LLAVE_POR_FACTURAR: ["facturacion", "por-facturar"],
  usePorFacturar: () => ({
    isPending: false,
    isError: false,
    data: {
      ambiente: "simulado",
      desde: "2026-08-08",
      eventos,
      facturados,
      facturados_fuera: fuera,
      aprobadas,
    },
  }),
}));
const marcarFacturadoFuera = vi.fn().mockResolvedValue({ ok: true });
const devolverAPorFacturar = vi.fn().mockResolvedValue({ ok: true });
const leerOrdenesPendientes = vi
  .fn()
  .mockResolvedValue({ leidas: 0, sin_leer: [] });
vi.mock("../../services/facturas.service", () => ({
  marcarFacturadoFuera: (id: string) => marcarFacturadoFuera(id),
  devolverAPorFacturar: (id: string) => devolverAPorFacturar(id),
  leerOrdenesPendientes: () => leerOrdenesPendientes(),
}));
vi.mock("../../components/toast/Toast", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));
vi.mock("./RevisionDeLaFacturacion", () => ({
  default: ({
    eventos,
    noLeidas,
    aprobadas: guardadas = [],
  }: {
    eventos: { numero: number }[];
    noLeidas: { nombre: string }[];
    aprobadas?: unknown[];
  }) => (
    <p>
      revisar: {eventos.map((e) => e.numero).join(", ")}
      {guardadas.length ? ` · guardadas: ${guardadas.length}` : ""}
      {noLeidas.length
        ? ` · no leídas: ${noLeidas.map((n) => n.nombre).join(", ")}`
        : ""}
    </p>
  ),
}));

afterEach(() => {
  cleanup();
  eventos = [];
  fuera = [];
  facturados = [];
  aprobadas = [];
  vi.clearAllMocks();
});

const EVENTO = {
  id: "ev-473",
  numero: 473,
  estado: "realizada",
  tipoDeEvento: "Seminario",
  fecha: "2026-08-10",
  cliente: "Municipalidad",
  total: 1245000,
  emitido: 0,
  queda: 1245000,
  ocs: 1,
};

const abrir = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <PorFacturar />
      </MemoryRouter>
    </QueryClientProvider>,
  );

describe("Por facturar", () => {
  it("§9.82: las seis columnas de las tres pestañas; en «Total» lo que queda con lo emitido debajo, y en la fila solo «No emitir»", () => {
    eventos = [
      {
        id: "ev-501",
        numero: 501,
        estado: "aceptada",
        tipoDeEvento: "Paseo fin de año",
        fecha: "2026-12-06",
        cliente: "CCU",
        total: 1000000,
        emitido: 400000,
        queda: 600000,
        ocs: 1,
      },
    ];
    abrir();
    expect(screen.getByRole("link", { name: "#501" })).toHaveAttribute(
      "href",
      "/post-venta/ev-501",
    );
    for (const titulo of [
      "Fecha",
      "Qué",
      "Cliente",
      "Estado",
      "Total",
      "Acción",
    ])
      expect(
        screen.getByRole("columnheader", { name: titulo }),
      ).toBeInTheDocument();
    expect(screen.getByText("$600.000")).toBeInTheDocument();
    expect(screen.getByText("emitido $400.000")).toBeInTheDocument();
    // Sin el chip de antigüedad en la fila (§9.82).
    expect(screen.queryByText(/^\d+d$/)).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "No emitir" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /^Facturar$/ }),
    ).not.toBeInTheDocument();
  });

  it("marca uno o varios y «Emitir seleccionadas» abre la revisión con ellos (§9.31)", () => {
    eventos = [501, 502].map((numero) => ({
      id: `ev-${numero}`,
      numero,
      estado: "aceptada",
      tipoDeEvento: null,
      fecha: "2026-12-06",
      cliente: "CCU",
      total: 100000,
      emitido: 0,
      queda: 100000,
      ocs: 0,
    }));
    abrir();
    expect(
      screen.getByRole("button", { name: /Emitir seleccionadas/ }),
    ).toBeDisabled();
    fireEvent.click(screen.getByRole("checkbox", { name: "Marcar todos" }));
    fireEvent.click(
      screen.getByRole("button", { name: "Emitir seleccionadas (2)" }),
    );
    expect(screen.getByText("revisar: 501, 502")).toBeInTheDocument();
  });

  it("pinchar en la fila la marca; el enlace del evento no (Felipe, 09-12-2026)", () => {
    eventos = [501].map((numero) => ({
      id: `ev-${numero}`,
      numero,
      estado: "aceptada",
      tipoDeEvento: null,
      fecha: "2026-12-06",
      cliente: "CCU",
      total: 100000,
      emitido: 0,
      queda: 100000,
      ocs: 0,
    }));
    abrir();
    const casilla = screen.getByRole("checkbox", { name: "Marcar el #501" });
    fireEvent.click(screen.getByText("CCU"));
    expect(casilla).toBeChecked();
    fireEvent.click(screen.getByText("CCU"));
    expect(casilla).not.toBeChecked();
    fireEvent.click(screen.getByRole("link", { name: "#501" }));
    expect(casilla).not.toBeChecked();
  });

  it("sin nada pendiente, lo dice desde cuándo mira", () => {
    abrir();
    expect(
      screen.getByText(/Todos los eventos desde el 08-08-2026 están emitidos/),
    ).toBeInTheDocument();
  });

  it("la fila, solo con sus columnas: «Con OC», y sus OC y la factura en Documentos van a la revisión (§9.31)", () => {
    eventos = [
      {
        ...EVENTO,
        tiene_factura_en_documentos: true,
        ordenes: [
          {
            id: 1,
            numero: "4500123",
            total: 1245000,
            facturado: 0,
            queda: 1245000,
            estado: "pendiente",
          },
        ],
      },
    ];
    abrir();
    expect(screen.getByText("Con OC")).toBeInTheDocument();
    expect(
      screen.queryByText("Tiene factura en Documentos"),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/OC 4500123/)).not.toBeInTheDocument();
  });

  it("pendiente o parcial con el % facturado (§9.26), sin repetir la OC en la fila (§9.31)", () => {
    eventos = [
      {
        ...EVENTO,
        id: "ev-118",
        numero: 118,
        cliente: "CCU",
        total: 20000000,
        emitido: 10000000,
        queda: 10000000,
        ocs: 2,
        facturacion: "parcial",
        porcentaje_facturado: 50,
        ordenes: [
          {
            id: 1,
            numero: "4500001",
            total: 10000000,
            facturado: 10000000,
            queda: 0,
            estado: "facturado",
          },
          {
            id: 2,
            numero: "4500002",
            total: 10000000,
            facturado: 0,
            queda: 10000000,
            estado: "pendiente",
          },
        ],
        se_factura: { oc: "4500002", monto: 10000000 },
      },
      { ...EVENTO, facturacion: "pendiente" },
    ];
    abrir();
    expect(screen.getByText("Parcial")).toBeInTheDocument();
    expect(screen.getByText("50 % facturado")).toBeInTheDocument();
    expect(screen.getByText("Pendiente")).toBeInTheDocument();
    expect(screen.queryByText("facturada")).not.toBeInTheDocument();
    expect(screen.queryByText("OC 4500002")).not.toBeInTheDocument();
  });

  it("la primera lectura: Bela lee sola las OC sin leer, y lo que no pudo llega a la revisión (§9.26 y §9.31)", async () => {
    eventos = [{ ...EVENTO, ocs_sin_leer: 2 }];
    leerOrdenesPendientes.mockResolvedValueOnce({
      leidas: 1,
      sin_leer: [
        {
          documento_id: 9,
          nombre: "oc.pdf",
          motivo: "no encontró el total",
          quotation_id: "ev-473",
          numero: 473,
        },
      ],
    });
    abrir();
    // §9.80: sin aviso de BelIA a la vista; el botón espera mientras lee.
    expect(screen.queryByText(/Bela está leyendo/)).toBeNull();
    expect(
      screen.getByRole("button", { name: /Emitir seleccionadas/ }),
    ).toHaveAttribute("title", "Preparando las órdenes de compra…");
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: /Emitir seleccionadas/ }),
      ).not.toHaveAttribute("title", "Preparando las órdenes de compra…"),
    );
    expect(leerOrdenesPendientes).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("checkbox", { name: "Marcar el #473" }));
    fireEvent.click(
      screen.getByRole("button", { name: "Emitir seleccionadas (1)" }),
    );
    expect(
      screen.getByText("revisar: 473 · no leídas: oc.pdf"),
    ).toBeInTheDocument();
  });

  it("sin OC por leer no le pide nada a Bela", () => {
    eventos = [EVENTO];
    abrir();
    expect(leerOrdenesPendientes).not.toHaveBeenCalled();
  });

  it("§9.84: solo lo pendiente; lo facturado y lo marcado ya no van plegados abajo", () => {
    facturados = [
      { ...EVENTO, emitido: 1245000, queda: 0, facturacion: "facturado" },
    ];
    fuera = [
      {
        ...EVENTO,
        id: "ev-474",
        marcado_por: "Felipe",
        marcado_en: "2026-11-07T20:00:00Z",
      },
    ];
    abrir();
    expect(screen.queryByText(/Facturados en Eventia/)).not.toBeInTheDocument();
    expect(
      screen.queryByText(/Facturados fuera de Eventia/),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Devolver" }),
    ).not.toBeInTheDocument();
  });

  it("§9.84: el evento que vuelve de una nota de venta llega marcado", () => {
    eventos = [EVENTO];
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <PorFacturar marcar="ev-473" />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(
      screen.getByRole("checkbox", { name: "Marcar el #473" }),
    ).toBeChecked();
    expect(
      screen.getByRole("button", { name: "Emitir seleccionadas (1)" }),
    ).toBeInTheDocument();
  });

  it("«No emitir» pide el porqué («Ya está facturado», el único que Eventos guarda) y lo saca de la lista", async () => {
    eventos = [EVENTO];
    abrir();
    fireEvent.click(screen.getByRole("button", { name: "No emitir" }));
    // En una línea bajo la fila, para que las columnas no se muevan.
    // Un solo motivo: una sola pregunta, sin «¿Por qué?» (18-12-2026).
    expect(
      screen.getByText("¿Sacar de la lista porque ya está facturado?"),
    ).toBeInTheDocument();
    expect(screen.queryByRole("radio")).toBeNull();
    expect(
      screen.queryByRole("radio", { name: "Está repetida" }),
    ).not.toBeInTheDocument();
    expect(marcarFacturadoFuera).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Sí, sacar" }));
    await waitFor(() =>
      expect(marcarFacturadoFuera).toHaveBeenCalledWith("ev-473"),
    );
  });

  it("§9.95: cada bloque muestra solo sus eventos", () => {
    eventos = [
      EVENTO,
      { ...EVENTO, id: "j", numero: 873, fecha: "2099-03-04" },
    ];
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <PorFacturar bloque="proximos" />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(screen.getByText("#873")).toBeInTheDocument();
    expect(screen.queryByText("#473")).toBeNull();
  });

  it("§9.92: marcadas varias, «No emitir» las saca todas con una sola pregunta; la que falla queda marcada", async () => {
    eventos = [EVENTO, { ...EVENTO, id: "ev-474", numero: 474 }];
    marcarFacturadoFuera.mockImplementation((id: string) =>
      id === "ev-474"
        ? Promise.reject(new Error("no"))
        : Promise.resolve({ ok: true }),
    );
    abrir();
    expect(screen.queryByRole("button", { name: /No emitir \(/ })).toBeNull();
    fireEvent.click(screen.getByRole("checkbox", { name: "Marcar todos" }));
    fireEvent.click(screen.getByRole("button", { name: "No emitir (2)" }));
    expect(
      screen.getByText("¿Sacar 2 de la lista porque ya se facturaron?"),
    ).toBeInTheDocument();
    expect(marcarFacturadoFuera).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Sí, sacar" }));
    await screen.findByRole("button", { name: "No emitir (1)" });
    expect(marcarFacturadoFuera.mock.calls.map((c) => c[0])).toEqual([
      "ev-473",
      "ev-474",
    ]);
    expect(
      screen.getByRole("checkbox", { name: "Marcar el #474" }),
    ).toBeChecked();
    expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/#474/));
    marcarFacturadoFuera.mockResolvedValue({ ok: true });
  });

  it("§9.92: sin el permiso, tampoco con varias marcadas", () => {
    eventos = [EVENTO];
    permisos = ["facturacion_eventos"];
    abrir();
    fireEvent.click(screen.getByRole("checkbox", { name: "Marcar todos" }));
    expect(screen.queryByRole("button", { name: /No emitir/ })).toBeNull();
    permisos = ["facturacion_eventos", "facturacion_ya_facturado"];
  });

  it("sin el permiso reservado del súper administrador, «No emitir» no aparece (§9.65)", () => {
    eventos = [EVENTO];
    permisos = ["facturacion_eventos"];
    abrir();
    expect(screen.getByText("#473")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "No emitir" }),
    ).not.toBeInTheDocument();
    permisos = ["facturacion_eventos", "facturacion_ya_facturado"];
  });

  it("el buscador encuentra por contacto, RUT, N° de cotización y OC (§9.31)", () => {
    eventos = [
      {
        ...EVENTO,
        id: "ev-501",
        numero: 501,
        cliente: "CCU",
        contacto: "María Pérez",
        ruts: ["90413000-1"],
        ordenes: [
          {
            id: 1,
            numero: "4500123",
            total: 1245000,
            facturado: 0,
            queda: 1245000,
            estado: "pendiente",
            rut: "99554560-8",
          },
        ],
      },
      {
        ...EVENTO,
        id: "ev-502",
        numero: 502,
        cliente: "Linde",
        contacto: "Juan Soto",
      },
    ];
    abrir();
    const buscar = (texto: string) =>
      fireEvent.change(screen.getByRole("searchbox", { name: "Buscar" }), {
        target: { value: texto },
      });
    const se = (n: number) => screen.queryByRole("link", { name: `#${n}` });
    buscar("maria");
    expect(se(501)).toBeInTheDocument();
    expect(se(502)).not.toBeInTheDocument();
    buscar("90.413.000");
    expect(se(501)).toBeInTheDocument();
    buscar("995545608");
    expect(se(501)).toBeInTheDocument();
    buscar("502");
    expect(se(502)).toBeInTheDocument();
    expect(se(501)).not.toBeInTheDocument();
    buscar("4500123");
    expect(se(501)).toBeInTheDocument();
    buscar("nadie");
    expect(
      screen.getByText("Ningún evento por facturar coincide con «nadie»."),
    ).toBeInTheDocument();
  });

  it("lo aprobado que espera: la fila dice «Aprobada», con quién y cuándo, y la revisión lo recibe (§9.48)", () => {
    eventos = [
      EVENTO,
      {
        ...EVENTO,
        id: "ev-480",
        numero: 480,
        // Va en una factura por OC, y solo una de las dos está aprobada.
        ordenes: [
          {
            id: 7,
            numero: "OC-7",
            total: 500000,
            facturado: 0,
            queda: 500000,
            estado: "pendiente",
          },
          {
            id: 8,
            numero: "OC-8",
            total: 745000,
            facturado: 0,
            queda: 745000,
            estado: "pendiente",
          },
        ],
      },
      { ...EVENTO, id: "ev-490", numero: 490 },
    ];
    aprobadas = [
      {
        quotation_id: "ev-473",
        oc_id: null,
        pedida: {},
        aprobada_por_nombre: "Camila Soto",
        aprobada_en: "2026-11-10T15:00:00Z",
      },
      {
        quotation_id: "ev-480",
        oc_id: 8,
        pedida: {},
        aprobada_por_nombre: "Felipe Vargas",
        aprobada_en: "2026-11-11T15:00:00Z",
      },
    ];
    abrir();
    expect(screen.getAllByText("Aprobada")).toHaveLength(2);
    expect(screen.getByText("Camila · 10 nov.")).toBeInTheDocument();
    expect(screen.getByText("1 de 2 · Felipe · 11 nov.")).toBeInTheDocument();
    // El que no tiene nada aprobado, como siempre.
    expect(screen.getAllByText("Pendiente")).toHaveLength(1);
    // Sin botón aparte: se marca y se entra por «Emitir seleccionadas».
    fireEvent.click(screen.getByLabelText("Marcar el #473"));
    fireEvent.click(
      screen.getByRole("button", { name: /Emitir seleccionadas/ }),
    );
    expect(screen.getByText("revisar: 473 · guardadas: 2")).toBeInTheDocument();
  });
});
