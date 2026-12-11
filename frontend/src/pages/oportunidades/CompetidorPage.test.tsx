// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as competencia from "../../services/competencia.service";
import type { FichaDeMercado } from "../../services/competencia.service";
import CompetidorPage from "./CompetidorPage";

// LA FICHA DE UN COMPETIDOR COMO ESTUDIO DE MERCADO (decisión 71, 23-10).
// Felipe: "me gustaría ver en cuáles más él participó y perdió, él
// participó y ganó... qué tipo de cosas hacen y a quién les venden".

vi.mock("../../services/competencia.service", () => ({
  getFichaDeMercado: vi.fn(),
}));
const c = vi.mocked(competencia);

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const pintar = (rut: string) =>
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <MemoryRouter initialEntries={[`/oportunidades/competidores/${rut}`]}>
        <Routes>
          <Route
            path="/oportunidades/competidores/:rut"
            element={<CompetidorPage />}
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );

const FICHA: FichaDeMercado = {
  rut: "77067895-1",
  nombre: "CENTRO TURISTICO SOL DE QUILLON SPA",
  seguido: true,
  descartado: false,
  resumen: {
    participaciones: 2,
    ganadas: 1,
    perdidas: 1,
    monto_ganado: 12_000_000,
    ultima: "2025-10-03",
    compradores: [
      { nombre: "ILUSTRE MUNICIPALIDAD DE QUILLON", veces: 2, ganadas: 1 },
    ],
  },
  encuentros: [
    {
      codigo: "4364-5-LE25",
      proceso: "Día del Profesor 2025",
      organismo: "ILUSTRE MUNICIPALIDAD DE QUILLON",
      fecha: "2025-09-20",
      su_oferta: 12_000_000,
      tu_oferta: 10_000_000,
      gano_el: true,
      ganaste: false,
      diferencia_de_precio: 20,
      lineas_comparadas: 1,
    },
  ],
  licitaciones: [
    {
      codigo: "4364-5-LE25",
      proceso: "Día del Profesor 2025",
      organismo: "ILUSTRE MUNICIPALIDAD DE QUILLON",
      comuna: "Quillón",
      fecha: "2025-10-03",
      su_oferta: 12_000_000,
      lineas: 1,
      detalle: "Almuerzo y salón",
      gano: true,
      ganadores: [
        {
          rut: "77067895-1",
          nombre: "CENTRO TURISTICO SOL DE QUILLON SPA",
          monto: 12_000_000,
        },
      ],
      ofertas: 2,
      contigo: true,
    },
    {
      codigo: "4364-9-LE24",
      proceso: "Fiesta de fin de año 2024",
      organismo: "ILUSTRE MUNICIPALIDAD DE QUILLON",
      comuna: "Quillón",
      fecha: "2024-12-01",
      su_oferta: 8_000_000,
      lineas: 1,
      detalle: null,
      gano: false,
      ganadores: [{ rut: "78000111-2", nombre: "LAS ROSAS", monto: 7_500_000 }],
      ofertas: 3,
      contigo: false,
    },
  ],
};

describe("La ficha de un competidor", () => {
  it("cuánto participa y gana, a quién le vende, cuándo compitió contigo y todas sus licitaciones (con quién le ganó)", async () => {
    c.getFichaDeMercado.mockResolvedValue(FICHA);
    pintar("77067895-1");
    expect(
      await screen.findByRole("heading", {
        name: "CENTRO TURISTICO SOL DE QUILLON SPA",
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("Lo sigues")).toBeInTheDocument();
    expect(
      screen.getByText(
        "ILUSTRE MUNICIPALIDAD DE QUILLON · participó 2, ganó 1",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Ganó él · Su precio: 20 % más caro que el tuyo"),
    ).toBeInTheDocument();
    const perdida = screen
      .getByText("Fiesta de fin de año 2024")
      .closest("li")!;
    expect(within(perdida).getByText(/Ganó LAS ROSAS/)).toBeInTheDocument();
    expect(within(perdida).getByText(/Perdió, ofertó/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Ganó (1)" }));
    expect(
      screen.queryByText("Fiesta de fin de año 2024"),
    ).not.toBeInTheDocument();
    expect(screen.getAllByText("Día del Profesor 2025").length).toBeGreaterThan(
      0,
    );
  });

  it("sin nada en las actas ni en lo adjudicado, lo dice", async () => {
    c.getFichaDeMercado.mockRejectedValue(new Error("404"));
    pintar("76111222-3");
    expect(
      await screen.findByText(
        "No encontramos a ese proveedor en las actas ni en lo adjudicado en tu zona.",
      ),
    ).toBeInTheDocument();
  });
});

// «LO QUE HA GANADO» (decisión 164, 11-12-2026). Felipe: «necesito que
// muestre el historial, pueden ser las últimas 30 o quizá agruparla de
// alguna forma». Del mercado: licitaciones y compras ágiles juntas.
const GANADAS: NonNullable<FichaDeMercado["ganadas"]> = {
  resumen: {
    ganadas_90_dias: 3,
    monto_90_dias: 17_232_920,
    ganadas: 33,
    monto: 90_000_000,
    ultima: null,
  },
  hasta: { licitaciones: "2026-12-10", compras_agiles: "2026-11-01" },
  ultimas: [
    {
      codigo: "5040-282-COT26",
      tipo: "compra_agil",
      fecha: "2026-11-28",
      nombre: "Malón de bienvenida",
      organismo_codigo: "5040",
      organismo: "ILUSTRE MUNICIPALIDAD DE QUILLON",
      comuna: "Quillón",
      region: "Región del Ñuble",
      monto: 1_400_000,
      oferentes: 1,
    },
    {
      codigo: "1295444-47-COT26",
      tipo: "compra_agil",
      fecha: "2026-11-26",
      nombre: "Paseo fin de año del Cementerio General",
      organismo_codigo: "1295444",
      organismo: "CORPORACION SOCIAL Y CULTURAL DE CONCEPCION",
      comuna: null,
      region: "Región del Biobío",
      monto: 2_479_979,
      oferentes: 2,
    },
    {
      codigo: "4364-13-LE26",
      tipo: "licitacion",
      fecha: "2026-10-19",
      nombre: "Día del Profesor y Asistentes",
      organismo_codigo: "5040",
      organismo: "Ilustre Municipalidad de Quillon",
      comuna: "Quillón",
      region: "Región del Ñuble",
      monto: 13_352_941,
      oferentes: 2,
    },
  ],
};

describe("Lo que ha ganado", () => {
  it("las últimas, con compras ágiles, hasta cuándo llegan los datos, y agrupadas por mes o por comprador", async () => {
    c.getFichaDeMercado.mockResolvedValue({ ...FICHA, ganadas: GANADAS });
    pintar("77067895-1");
    const seccion = (
      await screen.findByRole("heading", { name: "Lo que ha ganado" })
    ).closest("section") as HTMLElement;
    const s = within(seccion);
    expect(s.getByText(/En 90 días: 3 ganadas/)).toBeInTheDocument();
    expect(s.getByText(/Ganó 33 en 3 años/)).toBeInTheDocument();
    expect(
      s.getByText(
        /compras ágiles hasta noviembre 2026 \(las de diciembre llegan los primeros días de enero\)/,
      ),
    ).toBeInTheDocument();
    // La lista, de la más nueva: la compra ágil del 28-11 primero.
    const filas = s.getAllByRole("row").slice(1);
    expect(filas).toHaveLength(3);
    expect(filas[0]).toHaveTextContent("Compra ágil");
    expect(filas[0]).toHaveTextContent("Ilustre Municipalidad de Quillon");
    expect(filas[0]).toHaveTextContent("Malón de bienvenida");
    expect(filas[2]).toHaveTextContent("Licitación");
    // El enlace de una compra ágil va al buscador de compras ágiles.
    expect(s.getByRole("link", { name: /5040-282-COT26/ })).toHaveAttribute(
      "href",
      expect.stringContaining("buscador.mercadopublico.cl"),
    );

    fireEvent.click(s.getByRole("button", { name: "Por comprador" }));
    // Quillón, escrito de dos formas, es un solo comprador con 2 ganadas.
    expect(
      s.getByText(/^Ilustre Municipalidad de Quillon · 2 ganadas/),
    ).toBeInTheDocument();

    fireEvent.click(s.getByRole("button", { name: "Por mes" }));
    expect(s.getByText(/^noviembre 2026 · 2 ganadas/)).toBeInTheDocument();
    expect(s.getByText(/^octubre 2026 · 1 ganada/)).toBeInTheDocument();
  });

  it("si la consulta al mercado falló, lo dice en su lugar y no como «no ganó nada»", async () => {
    c.getFichaDeMercado.mockResolvedValue({ ...FICHA, ganadas_error: true });
    pintar("77067895-1");
    const seccion = (
      await screen.findByRole("heading", { name: "Lo que ha ganado" })
    ).closest("section") as HTMLElement;
    expect(within(seccion).getByRole("alert")).toHaveTextContent(
      "No pudimos traer lo que ha ganado",
    );
    expect(within(seccion).queryByText(/No ganó nada/)).not.toBeInTheDocument();
    // El resto de la ficha, de las actas, sigue ahí.
    expect(screen.getByText(/Todas sus licitaciones/)).toBeInTheDocument();
  });

  it("una ganada en UF o dólares no trae monto en pesos: «—», no «$0»", async () => {
    const enUF = { ...GANADAS.ultimas[0], codigo: "2173-67-LE24", monto: null };
    c.getFichaDeMercado.mockResolvedValue({
      ...FICHA,
      ganadas: { ...GANADAS, ultimas: [enUF] },
    });
    pintar("77067895-1");
    const seccion = (
      await screen.findByRole("heading", { name: "Lo que ha ganado" })
    ).closest("section") as HTMLElement;
    const [fila] = within(seccion).getAllByRole("row").slice(1);
    expect(fila).toHaveTextContent("—");
    expect(fila).not.toHaveTextContent("$0");
  });
});
