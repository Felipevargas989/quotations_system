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
import * as servicio from "../../services/oportunidades.service";
import * as delVeredicto from "../../services/veredicto.service";
import type { VeredictoDeLaValidacion } from "../../services/veredicto.service";
import ValidacionDeDocumentos from "./ValidacionDeDocumentos";

// «VALIDAR TODO», EL PASO 3 DE «MI POSTULACIÓN». Desde la decisión 159
// (02-12) la pantalla solo pinta lo que calcula el motor
// (`el-veredicto.ts`, con sus pruebas en `el-veredicto.spec.ts`): aquí se
// prueba que cada estado sale con su palabra y su color, el cartel, y que
// el botón pide validar.

vi.mock("../../services/oportunidades.service", () => ({
  getAnalisis: vi.fn(),
  getAdjuntos: vi.fn(),
  pedirValidacion: vi.fn(),
}));
vi.mock("../../services/veredicto.service", () => ({
  getVeredicto: vi.fn(),
}));
vi.mock("../../components/toast/Toast", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));
const s = { ...vi.mocked(servicio), ...vi.mocked(delVeredicto) };

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const OS10 = "AUTOIZACION RENOVAC. EMPRESA 2024.pdf";
const OS10_DE_LAS_BASES =
  "Registro de empresa de guardias o de guardias de seguridad ante OS10 de Carabineros de Chile, vigente";

const VALIDACION = {
  id: 50,
  estado: "listo" as const,
  creado_en: "2026-12-02T23:18:01Z",
  terminado_en: "2026-12-02T23:19:30Z",
  costo_usd: 0.66,
  error: null,
  resumen: "Casi lista.",
  archivos_leidos: 25,
  no_leidos: [],
};

const listos = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    que: `Requisito ${i + 1}`,
    estado: "listo" as const,
    detalle: [],
    donde: `Doc ${i + 1}.pdf`,
    de: "ia" as const,
  }));

const pintar = (veredicto: VeredictoDeLaValidacion) => {
  s.getAnalisis.mockResolvedValue({ id: 5, estado: "listo" } as never);
  s.getAdjuntos.mockResolvedValue([]);
  s.getVeredicto.mockResolvedValue(veredicto);
  return render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <ValidacionDeDocumentos oportunidadId={23433} />
    </QueryClientProvider>,
  );
};

describe("Validar todo (decisión 159: la pantalla solo pinta)", () => {
  it("la validación 50 de la 1532886-7: el OS10 sale una sola vez, «Revisar» en amarillo, y luz verde", async () => {
    pintar({
      cartel: "avisos",
      vigente: true,
      cambios: [],
      lectura: { leidos: 15, de: 15 },
      validacion: VALIDACION,
      filas: [
        {
          que: OS10_DE_LAS_BASES,
          estado: "revisar",
          detalle: [
            "La autorización OS10 está vigente hasta noviembre de 2027, pero es de la empresa de guardias que se subcontrata.",
          ],
          donde: OS10,
          de: "ia",
        },
        ...listos(34),
      ],
    });
    expect(await screen.findByText("Lista para postular")).toBeInTheDocument();
    expect(screen.getByText("Revisar")).toHaveClass("bg-amber-100");
    expect(screen.getAllByText(OS10_DE_LAS_BASES)).toHaveLength(1);
    expect(screen.getByText(`En «${OS10}»`)).toBeInTheDocument();
    expect(screen.getByText(/34 de 35 requisitos cumplen/)).toBeInTheDocument();
    expect(
      screen.getByText(/leyó 15 de 15 documentos del ZIP/),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Lo amarillo son avisos: no impiden postular."),
    ).toBeInTheDocument();
    expect(screen.queryByText(/No está en tu carpeta/)).toBeNull();
    expect(screen.queryByText(/Todavía no/)).toBeNull();
    // Lo que cumple no se lista.
    expect(screen.queryByText("Requisito 1")).toBeNull();
  });

  it("la validación 49: todo cumple, luz verde sin lista", async () => {
    pintar({
      cartel: "listo",
      vigente: true,
      cambios: [],
      validacion: VALIDACION,
      filas: listos(35),
    });
    expect(await screen.findByText("Lista para postular")).toBeInTheDocument();
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("cada estado rojo con su palabra; el cartel dice «Todavía no»; un aviso suelto usa su texto de título", async () => {
    pintar({
      cartel: "no",
      vigente: true,
      cambios: [],
      validacion: VALIDACION,
      filas: [
        {
          que: "Formulario de oferta económica",
          estado: "falta",
          detalle: ["No está en el ZIP."],
          donde: "",
          de: "ia",
        },
        {
          que: "Patente 1 SEM 2026.pdf",
          estado: "vencido",
          detalle: [
            "En «Mi empresa» vence antes del cierre: sube uno vigente.",
          ],
          donde: "Patente 1 SEM 2026.pdf",
          de: "hecho",
        },
        {
          que: "Declaración jurada simple, firmada",
          estado: "firmar",
          detalle: ["Completa.", "Va sin firma: usa «Firmar»."],
          donde: "Formulario N°2.docx",
          de: "ia",
        },
        {
          que: "",
          estado: "corregir",
          detalle: ["El RUT del Anexo 3 es de otra empresa."],
          donde: "",
          de: "ia",
        },
      ],
    });
    expect(
      await screen.findByText("Todavía no: falta algo obligatorio"),
    ).toBeInTheDocument();
    for (const palabra of ["Falta", "Vencido", "Firmar", "Corregir"]) {
      expect(screen.getByText(palabra)).toHaveClass("bg-red-50");
    }
    expect(
      screen.getByText("El RUT del Anexo 3 es de otra empresa."),
    ).toHaveClass("text-sm");
    expect(screen.getByText("Va sin firma: usa «Firmar».")).toBeInTheDocument();
  });

  it("validación vieja: lo dice arriba con lo que cambió", async () => {
    pintar({
      cartel: "vieja",
      vigente: false,
      cambios: ["Cambió «Anexo 1.docx»."],
      validacion: VALIDACION,
      filas: listos(3),
    });
    expect(
      await screen.findByText(
        "Cambió algo desde la última validación: vuelve a validar",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("Cambió «Anexo 1.docx».")).toBeInTheDocument();
  });

  it("«Validar todo» pide la validación y vuelve a leer el veredicto; mientras lee, lo dice", async () => {
    pintar({
      cartel: "sin_validar",
      vigente: false,
      cambios: [],
      validacion: null,
      filas: [],
    });
    s.pedirValidacion.mockResolvedValue({} as never);
    const boton = await screen.findByRole("button", { name: "Validar todo" });
    await waitFor(() => expect(boton).toBeEnabled());
    s.getVeredicto.mockResolvedValue({
      cartel: "validando",
      vigente: false,
      cambios: [],
      validacion: { ...VALIDACION, estado: "procesando" },
      filas: [],
    });
    fireEvent.click(boton);
    await waitFor(() => expect(s.pedirValidacion).toHaveBeenCalledWith(23433));
    expect(
      await screen.findByText(/Revisando todo contra las bases/),
    ).toBeInTheDocument();
  });
  it("159.2, la 24168: lo que no abrió sale «Sin leer», con su cartel y el contador que no calza a la vista", async () => {
    pintar({
      cartel: "sin_leer",
      vigente: true,
      cambios: [],
      lectura: { leidos: 2, de: 3 },
      validacion: VALIDACION,
      filas: [
        {
          que: "Fotografías reales del local, no referenciales",
          estado: "sin_leer",
          detalle: [
            "No se pudo leer 12 archivos de «Fotos del recinto.pdf»: es una imagen. La IA no opina de lo que no abrió.",
          ],
          donde: "Fotos del recinto.pdf",
          de: "ia",
        },
        ...listos(2),
      ],
    });
    expect(
      await screen.findByText("Todavía no: la IA no pudo leer todo el ZIP"),
    ).toBeInTheDocument();
    expect(screen.getByText("Sin leer")).toHaveClass("bg-orange-100");
    // En la línea de la última validación y, aparte, el aviso de que no calza.
    expect(screen.getAllByText(/leyó 2 de 3 documentos del ZIP/)).toHaveLength(
      2,
    );
    expect(
      screen.getByText(/La IA leyó 2 de 3 documentos del ZIP/),
    ).toHaveClass("text-orange-700");
  });
});
