// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as servicio from "../../services/semaforo.service";
import SemaforoOportunidades from "./SemaforoOportunidades";
import { aciertoDelVerde, diaCorto } from "./semaforo.utils";

// EL SEMÁFORO QUE APRENDE (decisión 161): las lecciones por decidir y la
// medición semanal. El motor va de mentira.

vi.mock("../../services/semaforo.service", () => ({
  getElSemaforo: vi.fn(),
  proponerLecciones: vi.fn(),
  decidirLeccion: vi.fn(),
}));
const s = vi.mocked(servicio);

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const cero = {
  descartadas: 0,
  estudiadas: 0,
  me_interesa: 0,
  postuladas: 0,
  ganadas: 0,
};

const leccion = (
  id: number,
  estado: servicio.EstadoDeLeccion,
  texto: string,
): servicio.LeccionDelSemaforo => ({
  id,
  semana: "2026-11-30",
  texto,
  porque: "De 8 verdes, descartaste 7",
  casos: ["A-1", "A-2"],
  efecto: "baja",
  estado,
  decidida_en: null,
  creado_en: "2026-11-30T10:00:00Z",
});

const pintar = () =>
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <SemaforoOportunidades />
    </QueryClientProvider>,
  );

describe("El semáforo que aprende", () => {
  it("el chip del verde: rojo si casi todas se descartan, verde si pocas", () => {
    expect(
      aciertoDelVerde({ verdes_tocadas: 8, verdes_descartadas: 7 }),
    ).toMatchObject({ texto: "7 de 8", clase: expect.stringContaining("red") });
    expect(
      aciertoDelVerde({ verdes_tocadas: 4, verdes_descartadas: 1 }),
    ).toMatchObject({ clase: expect.stringContaining("emerald") });
    expect(aciertoDelVerde({ verdes_tocadas: 0, verdes_descartadas: 0 })).toBe(
      null,
    );
    expect(diaCorto("2026-11-30")).toBe("30-11");
  });

  it("muestra las por decidir con Aprobar y Rechazar, y aprobar la manda al motor", async () => {
    s.getElSemaforo.mockResolvedValue({
      lecciones: [
        leccion(1, "propuesta", "El coffee en oficinas va amarillo"),
        leccion(2, "aprobada", "Regla aprobada"),
      ],
      semanas: [
        {
          desde: "2026-11-30",
          hasta: "2026-12-06",
          colores: {
            verde: { ...cero, descartadas: 7, postuladas: 1 },
            amarillo: cero,
            rojo: cero,
          },
          verdes_tocadas: 8,
          verdes_descartadas: 7,
        },
      ],
      corrida: {
        semana: "2026-11-30",
        origen: "manual",
        estado: "lista",
        decisiones: 21,
        propuestas: 1,
        costo_usd: "0.0412",
        error: null,
        terminado_en: "2026-11-30T10:01:00Z",
      },
      puede_proponer: false,
    });
    s.decidirLeccion.mockResolvedValue(leccion(1, "aprobada", "x"));
    pintar();
    expect(
      await screen.findByText("El coffee en oficinas va amarillo"),
    ).toBeInTheDocument();
    expect(screen.getByText("Regla aprobada")).toBeInTheDocument();
    expect(
      screen.getByText(/leyó 21 decisiones · 1 lecciones · US\$0,04/),
    ).toBeInTheDocument();
    expect(screen.getByText("7 de 8")).toBeInTheDocument();
    expect(screen.queryByText("Proponer las de esta semana")).toBeNull();
    fireEvent.click(screen.getByText("Aprobar"));
    await vi.waitFor(() =>
      expect(s.decidirLeccion).toHaveBeenCalledWith(1, "aprobada"),
    );
  });

  it("sin pasada esta semana ofrece pedirla", async () => {
    s.getElSemaforo.mockResolvedValue({
      lecciones: [],
      semanas: [],
      corrida: null,
      puede_proponer: true,
    });
    s.proponerLecciones.mockResolvedValue({ iniciada: true });
    pintar();
    fireEvent.click(await screen.findByText("Proponer las de esta semana"));
    await vi.waitFor(() => expect(s.proponerLecciones).toHaveBeenCalled());
    expect(
      screen.getByText("No hay lecciones por decidir."),
    ).toBeInTheDocument();
  });
});
