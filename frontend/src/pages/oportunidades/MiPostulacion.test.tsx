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
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as servicio from "../../services/oportunidades.service";
import { losPorFirmar, sinLosWordYaFirmados } from "./firmarTodos";
import MiPostulacion from "./MiPostulacion";

// MI POSTULACIÓN (19-10): «Firmar» en cada Word sin firma y «Firmar todos»
// para lo último que hizo la IA; cada firmado queda en PDF. Desde la
// decisión 79 (26-10) es «2 Tus documentos»: cada uno con su estado y,
// debajo, lo que falta o hay que revisar.

vi.mock("../../services/oportunidades.service", () => ({
  getAdjuntos: vi.fn(),
  getGeneraciones: vi.fn(),
  getValidacion: vi.fn().mockResolvedValue(null),
  firmarDocumentos: vi.fn(),
  subirAdjunto: vi.fn(),
  borrarAdjunto: vi.fn(),
}));
vi.mock("../../services/postulacion.service", () => ({
  getOfertaDeLaPostulacion: vi.fn().mockResolvedValue(null),
}));
vi.mock("../../components/toast/Toast", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));
vi.mock("../../components/FileViewLink", () => ({ default: () => null }));
vi.mock("./descargas", () => ({ descargarDelBalde: vi.fn() }));
vi.mock("./EditorDeWord", () => ({
  default: ({ adjunto }: { adjunto: servicio.AdjuntoDeOportunidad }) => (
    <p>Editando {adjunto.nombre}</p>
  ),
}));
const s = vi.mocked(servicio);

const archivo = (
  id: number,
  nombre: string,
  extra: Partial<servicio.AdjuntoDeOportunidad> = {},
) =>
  ({
    id,
    nombre,
    ruta: `c1/oportunidades/40/postulacion/x_${id}`,
    tipo: "",
    bytes: 1000,
    seccion: "postulacion",
    origen: "generado",
    viene_de: 6,
    creado_en: "2026-10-19T17:00:00.000Z",
    subido_por: null,
    quien: null,
    ...extra,
  }) as servicio.AdjuntoDeOportunidad;

const POSTULACION = [
  archivo(21, "Formulario N°1 - Identificación del oferente - lleno.docx"),
  archivo(22, "Formulario N°2 - Declaración jurada - lleno.docx"),
  archivo(23, "Formulario N°3 - Experiencia - lleno.docx"),
  archivo(24, "Formulario N°1 - Identificación del oferente - firmado.pdf", {
    origen: "firmado",
    viene_de: 21,
  }),
  // Un Word que quedó de antes: desde la decisión 160 entra en «Firmar
  // todos», como en el contador («Validar todo» avisa si es viejo).
  archivo(9, "Formularios_Anexos - lleno.docx"),
];

const GENERACIONES = {
  anexos: {
    id: 30,
    tipo: "anexos",
    estado: "listo",
    resultado: {
      documentos: [21, 22, 23].map((adjunto_id) => ({
        adjunto_id,
        nombre: "",
        que_se_hizo: "",
        pendientes:
          adjunto_id === 22
            ? [
                "RUT del representante legal: quedó en blanco.",
                "Firma del representante legal.",
              ]
            : [],
      })),
    },
  },
  firma: null,
  propuesta: null,
} as unknown as servicio.GeneracionesDeOportunidad;

beforeEach(() => {
  s.getAdjuntos.mockResolvedValue(POSTULACION);
  s.getGeneraciones.mockResolvedValue(GENERACIONES);
  s.firmarDocumentos.mockResolvedValue({
    id: 31,
    tipo: "firma",
    estado: "procesando",
  } as never);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const pintar = (congelada = false) =>
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <MiPostulacion oportunidadId={40} congelada={congelada} />
    </QueryClientProvider>,
  );

describe("Mi postulación", () => {
  it("«Tus documentos»: cada uno con su estado; lo que falta va al paso 3 (decisión 84)", async () => {
    pintar();
    expect(
      await screen.findByText(
        "1 de 4 firmados. Lo que falta o hay que revisar de cada uno está en el paso 3, «Validar todo».",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("firmado")).toBeInTheDocument();
    expect(screen.getByText("por completar")).toBeInTheDocument();
    // El 23 y el de antes, sin nada pendiente.
    expect(screen.getAllByText("por firmar")).toHaveLength(2);
    // Lo que dejó la IA ya no va bajo el documento: lo lista «Validar todo».
    expect(
      screen.queryByText("RUT del representante legal: quedó en blanco."),
    ).toBeNull();
    expect(screen.queryByText("Falta la firma.")).toBeNull();
  });

  it("«Abrir» muestra el Word sin firmar para verlo y editarlo (decisión 78)", async () => {
    pintar();
    const botones = await screen.findAllByRole("button", { name: "Abrir" });
    // Los Word sin firmar (22, 23 y el de antes); el PDF firmado no.
    expect(botones).toHaveLength(3);
    fireEvent.click(botones[0]);
    expect(
      await screen.findByText(
        "Editando Formulario N°2 - Declaración jurada - lleno.docx",
      ),
    ).toBeInTheDocument();
  });

  it("postulada, ya no se abre para editar", async () => {
    pintar(true);
    await screen.findAllByRole("button", { name: /^Firmar$/ });
    expect(screen.queryByRole("button", { name: "Abrir" })).toBeNull();
  });

  it("«Firmar todos» firma todo lo que la lista muestra por firmar", async () => {
    pintar();
    fireEvent.click(
      await screen.findByRole("button", { name: /Firmar todos \(3\)/ }),
    );
    expect(s.firmarDocumentos).not.toHaveBeenCalled();
    expect(
      screen.getByText(
        /A cada uno se le pone la foto de la firma y queda en PDF/,
      ),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Sí, firmar todos" }));
    await waitFor(() =>
      expect(s.firmarDocumentos).toHaveBeenCalledWith(40, [22, 23, 9]),
    );
  });

  it("«Firmar todos» cuenta lo mismo que la lista: cada Word con su «Firmar» (decisión 160)", () => {
    expect(losPorFirmar(POSTULACION)).toEqual([22, 23, 9]);
    expect(losPorFirmar([])).toEqual([]);
  });

  it("el Word ya firmado no se ve: queda su PDF firmado (decisión 57)", async () => {
    expect(sinLosWordYaFirmados(POSTULACION).map((a) => a.id)).toEqual([
      22, 23, 24, 9,
    ]);
    pintar();
    expect(
      await screen.findByText(
        /Formulario N°1 - Identificación del oferente - firmado/,
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(
        /Formulario N°1 - Identificación del oferente - lleno/,
      ),
    ).toBeNull();
    // Si se borra el firmado, el Word vuelve a aparecer para firmarlo.
    expect(
      sinLosWordYaFirmados(POSTULACION.filter((a) => a.id !== 24)).map(
        (a) => a.id,
      ),
    ).toContain(21);
  });
});

// La 1057706-8-COT26 (oportunidad 24557, 02-12), con sus filas de
// producción: la cotización del motor (1055, de la oferta) y las
// especificaciones (1056, de los anexos) por firmar, y la ficha técnica
// firmada (1062). «Firmar todos» no aparecía: contaba solo el 1056.
describe("la 24557 (decisión 160)", () => {
  const ANTES = [
    archivo(
      1055,
      "Propuesta de oferta económica (formulario con especificaciones técnicas) 1057706-8-COT26.docx",
      { viene_de: null },
    ),
    archivo(
      1056,
      "Propuesta de oferta económica - Especificaciones técnicas obligatorias - lleno.docx",
      { viene_de: 1049 },
    ),
    archivo(
      1062,
      "Ficha técnica del servicio ofertado 1057706-8-COT26 - firmado.pdf",
      { origen: "firmado", viene_de: null },
    ),
  ];
  const GENERACIONES_24557 = {
    anexos: {
      id: 190,
      tipo: "anexos",
      estado: "listo",
      resultado: { documentos: [{ adjunto_id: 1056, pendientes: [] }] },
    },
    propuesta: {
      id: 191,
      tipo: "propuesta",
      estado: "listo",
      resultado: { documentos: [{ adjunto_id: 1057, pendientes: [] }] },
    },
    firma: {
      id: 202,
      tipo: "firma",
      estado: "error",
      error: "La IA no entregó ningún documento.",
      creado_en: "2026-12-03T01:03:13.000Z",
    },
  };

  it("con dos por firmar, «Firmar todos (2)» firma los dos", async () => {
    s.getAdjuntos.mockResolvedValue(ANTES);
    s.getGeneraciones.mockResolvedValue(GENERACIONES_24557 as never);
    pintar();
    expect(await screen.findByText(/1 de 3 firmados/)).toBeInTheDocument();
    fireEvent.click(
      await screen.findByRole("button", { name: /Firmar todos \(2\)/ }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Sí, firmar todos" }));
    await waitFor(() =>
      expect(s.firmarDocumentos).toHaveBeenCalledWith(40, [1055, 1056]),
    );
  });

  it("el formulario sin lugar de firma queda «sin firma» y cuenta como listo", async () => {
    s.getAdjuntos.mockResolvedValue([
      ANTES[0],
      archivo(
        1063,
        "Propuesta de oferta económica - Especificaciones técnicas obligatorias - sin firma.pdf",
        { origen: "firmado", viene_de: 1049, sin_lugar_de_firma: true },
      ),
      ANTES[2],
    ]);
    s.getGeneraciones.mockResolvedValue(GENERACIONES_24557 as never);
    pintar();
    expect(
      await screen.findByText(
        /2 de 3 listos: 1 firmado y 1 sin firma \(el formulario no la pide\)\./,
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("sin firma")).toBeInTheDocument();
    expect(
      screen.getByText(
        /El formulario no tiene dónde firmar: va en PDF tal cual/,
      ),
    ).toBeInTheDocument();
    // Queda uno: con uno solo, se firma en su fila.
    expect(screen.queryByRole("button", { name: /Firmar todos/ })).toBeNull();
  });
});
