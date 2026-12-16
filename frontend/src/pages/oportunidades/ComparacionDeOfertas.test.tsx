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
import * as comparacion from "../../services/comparacion.service";
import * as oportunidades from "../../services/oportunidades.service";
import * as aprendizajes from "../../services/aprendizajes.service";
import { ACTA_FLORIDA } from "./actaDePrueba";
import ComparacionDeOfertas from "./ComparacionDeOfertas";
import { CASO, FLORIDA, trabajoListo } from "./comparacionDePrueba";

// LA COMPARACIÓN DE OFERTAS (decisión 41, 19-10). Felipe: "cargamos ambas
// ofertas, la mía va a salir de acá, la otra la descargo y la sumo, y que la
// IA analice porcentualmente quién cumple mejor según cada parámetro". Y POR
// LÍNEA, CON UN SOLO BOTÓN (decisión 125, 11-11): "recuerda que son dos
// líneas que se podrían postular de forma independiente"; "debemos mejorar
// esta interfaz"; con la maqueta, "mucho mejor, hazlo así". Y LO DE ABAJO,
// DESPUÉS DE LA RESOLUCIÓN (decisión 128, 11-11): "el reclamo creo que debe
// ser post resolución, si gano no reclamo, si pierdo sí, y debería ser una
// sección abajo... el para la próxima, lo eliminaremos, el resumen yo creo
// que igual".
//
// UNA SOLA HOJA (decisión 166, 15-12): "más ejecutiva, mucho texto, mucho
// desplegable, mucho botón"; con la maqueta, "Sí, constrúyela". El caso es la
// 3567-50-LE26; cómo se arma la tabla lo prueba `tablaDeLaComparacion.test`.

vi.mock("../../services/comparacion.service", () => ({
  getComparacion: vi.fn(),
  pedirComparacion: vi.fn(),
  subirOfertaDeCompetidor: vi.fn(),
  getEstadoDeTraerOfertas: vi.fn(),
  traerOfertas: vi.fn(),
  getReclamos: vi.fn(),
}));
vi.mock("../../services/oportunidades.service", () => ({
  getAdjuntos: vi.fn(),
  getAnalisis: vi.fn(() => Promise.resolve(null)),
  borrarAdjunto: vi.fn(),
  subirAdjunto: vi.fn(),
}));
// Lo que aprendemos de la comisión (decisión 60) tiene su propia prueba.
vi.mock("../../services/aprendizajes.service", () => ({
  getAprendizajes: vi.fn(() =>
    Promise.resolve({ comision: [], total: 0, trabajo: null }),
  ),
  pedirAprendizaje: vi.fn(),
}));
// «Ver» abre el archivo con un enlace firmado: aquí no se prueba.
vi.mock("../../components/FileViewLink", () => ({ default: () => null }));
const c = vi.mocked(comparacion);
const o = vi.mocked(oportunidades);

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  // El acta leída de una prueba no pasa a la siguiente.
  vi.mocked(aprendizajes.getAprendizajes).mockResolvedValue({
    comision: [],
    total: 0,
    trabajo: null,
  });
});

const archivo = (id: number, nombre: string, competidor: string | null) => ({
  id,
  nombre,
  ruta: `c1/x/${id}`,
  tipo: "application/pdf",
  bytes: 2048,
  origen: "subido",
  viene_de: null,
  competidor,
  creado_en: "2026-10-19T21:00:00.000Z",
  subido_por: null,
  quien: null,
});

const pintar = ({
  competencia = [] as unknown[],
  mias = [archivo(1, "Formulario N°5 - firmado.pdf", null)] as unknown[],
  actas = [] as unknown[],
  trabajo = null as unknown,
  esLicitacion = false,
  perdida = false,
} = {}) => {
  o.getAdjuntos.mockImplementation((_id, seccion) =>
    Promise.resolve(
      (seccion === "competencia"
        ? competencia
        : seccion === "acta"
          ? actas
          : mias) as never,
    ),
  );
  c.getComparacion.mockResolvedValue(trabajo as never);
  c.getEstadoDeTraerOfertas.mockResolvedValue({
    trayendo: false,
    ultima: null,
  });
  return render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <ComparacionDeOfertas
        oportunidadId={84}
        perdida={perdida}
        esLicitacion={esLicitacion}
      />
    </QueryClientProvider>,
  );
};

const DE_LA_COMPETENCIA = [
  archivo(31, "FORMULARIO N°4 CALIDAD DE LA OFERTA.docx.pdf", "TEXTUM"),
  archivo(32, "PATENTE TEXTUM.pdf", "TEXTUM"),
  archivo(33, "Formulario 4 - Calidad de la oferta.pdf", "BPM EVENTOS SPA"),
  archivo(34, "Anexo 4.pdf", "BLISS PRODUCCIONES"),
];

const abrirMenu = () =>
  fireEvent.click(screen.getByRole("button", { name: "Más acciones" }));
const elegir = (nombre: string | RegExp) => {
  abrirMenu();
  fireEvent.click(screen.getByRole("menuitem", { name: nombre }));
};
const opciones = () => {
  abrirMenu();
  const textos = screen.getAllByRole("menuitem").map((x) => x.textContent);
  abrirMenu();
  return textos;
};

const conElActa = (resultado: Record<string, unknown>) =>
  vi.mocked(aprendizajes.getAprendizajes).mockResolvedValue({
    comision: [],
    total: 8,
    trabajo: {
      id: 217,
      estado: "listo",
      tipo: "aprendizaje",
      resultado: {
        ganador: "Hacienda del Sol",
        prediccion: "fallo",
        por_que: "El acta evalúa una sola oferta.",
        resumen: "Revisó con rigor.",
        aprendizajes: [],
        guardados: 1,
        ...resultado,
      },
    },
  } as never);

describe("Comparación de ofertas: una sola hoja (decisión 166)", () => {
  it("con el acta: qué pasó, los criterios con cómo se ganan y los puntos de cada oferta con su motivo", async () => {
    conElActa({ evaluacion: ACTA_FLORIDA });
    pintar({
      esLicitacion: true,
      perdida: true,
      trabajo: trabajoListo(FLORIDA),
    });
    expect(
      await screen.findByRole("heading", {
        name: "Perdiste. Ganó Hacienda del Sol",
      }),
    ).toBeInTheDocument();
    const fila = (nombre: RegExp) =>
      within(screen.getByRole("row", { name: nombre }));
    const servicio = fila(/Cumplimiento del servicio/);
    expect(
      servicio.getByText("Ofrecer el menú igual al pedido"),
    ).toBeInTheDocument();
    expect(servicio.getAllByRole("cell").map((x) => x.textContent)).toEqual([
      "45",
      "45",
      "22,5Sin ensaladas",
    ]);
    expect(
      fila(/^Precio/)
        .getAllByRole("cell")
        .map((x) => x.textContent),
    ).toEqual(["39,2$15.850.000", "40IA: 38,8$16.000.000", "40$15.470.000"]);
    expect(screen.getByText("Queda más lejos")).toHaveClass("text-red-700");
    expect(
      screen.getByText(/La IA pronosticó que ganabas tú \(58 %\)/),
    ).toBeInTheDocument();
    expect(screen.getByText("No acertó")).toBeInTheDocument();
    expect(
      fila(/^Total · 100/)
        .getAllByRole("cell")
        .map((x) => x.textContent),
    ).toEqual(["99,2", "95IA: 98,8", "70En duda"]);
    expect(screen.getByText("según el acta")).toBeInTheDocument();
    expect(screen.getAllByText("pronóstico")).toHaveLength(2);
  });

  it("no hay más texto ni botones: lo que salió de la pantalla no está", async () => {
    conElActa({ evaluacion: ACTA_FLORIDA });
    pintar({
      esLicitacion: true,
      perdida: true,
      trabajo: trabajoListo(FLORIDA),
    });
    await screen.findByText(/^Perdiste/);
    expect(
      screen.queryByText(
        /Por qué perdiste|aprendemos|costó|Comparado el|Revisó con rigor/,
      ),
    ).not.toBeInTheDocument();
    expect(screen.getAllByRole("button")).toHaveLength(1);
  });

  it("antes del acta, el pronóstico: una tabla por línea, sin decir de dónde sale cada columna", async () => {
    pintar({ esLicitacion: true, trabajo: trabajoListo() });
    const l1 = await screen.findByRole("article", {
      name: "Línea 1 · Alimentación",
    });
    expect(within(l1).getByText("Pronóstico: gana TEXTUM")).toBeInTheDocument();
    expect(
      screen.getByRole("article", { name: "Línea 2 · Técnica" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("según el acta")).not.toBeInTheDocument();
  });
});

describe("El menú «⋯»", () => {
  it("compara de nuevo; el reclamo, solo en una perdida y con su plazo", async () => {
    c.getReclamos.mockResolvedValue({
      corresponde: true,
      sin_adjudicar: null,
      comparada: true,
      reclamo_hasta: "2099-12-22",
      tribunal_hasta: null,
      maximo: 3500,
      reclamos: [],
    } as never);
    c.pedirComparacion.mockResolvedValue({
      id: 41,
      estado: "procesando",
    } as never);
    pintar({
      esLicitacion: true,
      perdida: true,
      trabajo: trabajoListo(FLORIDA),
    });
    await screen.findByText("Perdiste.");
    await waitFor(() =>
      expect(opciones()).toEqual([
        "Volver a comparar",
        "Ver los archivos y el acta",
        "Subir un archivo",
        "Preparar un reclamo (hasta el 22-12)",
      ]),
    );
    elegir(/Preparar un reclamo/);
    expect(
      await screen.findByRole("region", { name: "Reclamos" }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cerrar" }));
    elegir("Volver a comparar");
    await waitFor(() => expect(c.pedirComparacion).toHaveBeenCalledWith(84));
    expect(
      await screen.findByText(/Trayendo las ofertas y comparando/),
    ).toBeInTheDocument();
  });

  it("si no se perdió, no hay reclamo ni se pregunta por él", async () => {
    pintar({ esLicitacion: true, trabajo: trabajoListo(FLORIDA) });
    await screen.findByText("Pronóstico: ganas tú");
    expect(opciones()).toHaveLength(3);
    expect(c.getReclamos).not.toHaveBeenCalled();
  });

  it("los archivos por oferente, con lo que faltó leer o traer; se pueden eliminar y el acta se lee a pedido", async () => {
    o.borrarAdjunto.mockResolvedValue(undefined as never);
    vi.mocked(aprendizajes.pedirAprendizaje).mockResolvedValue({} as never);
    pintar({
      esLicitacion: true,
      competencia: DE_LA_COMPETENCIA,
      actas: [archivo(50, "ACTA.pdf", null)],
      trabajo: trabajoListo(),
    });
    await screen.findByRole("article", { name: "Línea 1 · Alimentación" });
    elegir("Ver los archivos y el acta");
    const bpm = await screen.findByRole("region", { name: "BPM EVENTOS SPA" });
    expect(
      within(bpm).getByText(/Sin traer de Mercado Público: EXPERIENCIA/),
    ).toBeInTheDocument();
    expect(
      within(bpm).getByText(/Sin leer: planilla.xlsx/),
    ).toBeInTheDocument();
    const textum = screen.getByRole("region", { name: "TEXTUM" });
    fireEvent.click(
      within(textum).getByRole("button", {
        name: "Eliminar PATENTE TEXTUM.pdf",
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Sí, eliminar" }));
    await waitFor(() => expect(o.borrarAdjunto).toHaveBeenCalledWith(84, 32));

    const acta = screen.getByRole("region", { name: "Acta de evaluación" });
    expect(await within(acta).findByText(/ACTA.pdf/)).toBeInTheDocument();
    fireEvent.click(within(acta).getByRole("button", { name: "Leer el acta" }));
    await waitFor(() =>
      expect(aprendizajes.pedirAprendizaje).toHaveBeenCalledWith(84),
    );
  });

  it("subir: la oferta de un competidor pide de quién es; el acta no", async () => {
    c.subirOfertaDeCompetidor.mockResolvedValue({} as never);
    o.subirAdjunto.mockResolvedValue({} as never);
    pintar({ esLicitacion: true, trabajo: trabajoListo() });
    await screen.findByRole("article", { name: "Línea 1 · Alimentación" });
    const pdf = new File(["%PDF"], "Oferta.pdf", { type: "application/pdf" });
    const mandar = () =>
      fireEvent.change(screen.getByLabelText("Archivos"), {
        target: { files: [pdf] },
      });
    elegir("Subir un archivo");
    expect(
      screen.getByRole("button", { name: /Elegir los archivos/ }),
    ).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/De qué oferente/), {
      target: { value: "  Eventos del Sur " },
    });
    mandar();
    await waitFor(() =>
      expect(c.subirOfertaDeCompetidor).toHaveBeenCalledWith(
        84,
        pdf,
        "Eventos del Sur",
      ),
    );
    // Al terminar, la ventana se cierra sola.
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    elegir("Subir un archivo");
    fireEvent.click(screen.getByLabelText("El acta de evaluación"));
    mandar();
    await waitFor(() =>
      expect(o.subirAdjunto).toHaveBeenCalledWith(84, pdf, "acta"),
    );
  });
});

describe("Antes de comparar, y lo que hay que avisar", () => {
  it("en una compra ágil se sube primero la oferta; en una licitación se traen solas", async () => {
    const { unmount } = pintar();
    expect(
      await screen.findByRole("button", { name: "Comparar con IA" }),
    ).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Subir una oferta" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    unmount();
    c.pedirComparacion.mockResolvedValue({
      id: 41,
      estado: "procesando",
    } as never);
    pintar({ esLicitacion: true });
    fireEvent.click(
      await screen.findByRole("button", { name: "Traer y comparar" }),
    );
    await waitFor(() => expect(c.pedirComparacion).toHaveBeenCalledWith(84));
  });

  it("si la comparación falló dice por qué y deja reintentar; sin postulación, lo avisa", async () => {
    pintar({
      esLicitacion: true,
      mias: [],
      trabajo: {
        ...trabajoListo(null),
        estado: "error",
        error: "Solo tu empresa presentó oferta: no hay con quién comparar.",
      },
    });
    expect(
      await screen.findByText(/Solo tu empresa presentó oferta/),
    ).toBeInTheDocument();
    expect(
      await screen.findByText(/Todavía no hay nada en «Mi postulación»/),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Traer y comparar" }),
    ).toBeEnabled();
  });

  it("si faltó traer o leer algo, una línea en ámbar (decisión 163)", async () => {
    const [tuya, bliss] = CASO.lectura ?? [];
    pintar({
      esLicitacion: true,
      trabajo: trabajoListo({
        ...CASO,
        lectura: [
          tuya,
          {
            ...bliss,
            sin_traer: [
              {
                nombre: "Patente.pdf",
                motivo: "Mercado Público no lo entregó",
              },
            ],
          },
        ],
      }),
    });
    expect(
      await screen.findByText(/Mercado Público no entregó 1 archivo/),
    ).toHaveClass("text-amber-800");
    expect(
      screen.getByText(/La IA no pudo leer 3 archivos/),
    ).toBeInTheDocument();
  });
});
