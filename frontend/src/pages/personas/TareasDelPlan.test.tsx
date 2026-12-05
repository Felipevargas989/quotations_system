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
import * as servicio from "../../services/tareas-del-dia.service";
import { cuerpoDeLaHoja } from "../../utils/imprimirHoja";
import {
  CeldasDeTareas,
  PlanDelDiaProvider,
  TareasGeneralesDelDia,
} from "./TareasDelPlan";

// LAS TAREAS DEL PLAN DEL DÍA (Felipe, 05-12-2026, doc 10 §21).

vi.mock("../../services/tareas-del-dia.service", () => ({
  getTareasDelDia: vi.fn(),
  guardarTareasDeLaPersona: vi.fn(),
  guardarTareasGenerales: vi.fn(),
}));
const s = vi.mocked(servicio);

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const DIA = "2026-12-05";

const pintar = (puedeEditar: boolean) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <PlanDelDiaProvider value={{ dia: DIA, puedeEditar }}>
        <div data-testid="hoja">
          <table>
            <tbody>
              <tr>
                <td>Camila</td>
                <CeldasDeTareas personId={7} />
              </tr>
              <tr>
                <td>Fabiola</td>
                <CeldasDeTareas personId={8} />
              </tr>
            </tbody>
          </table>
          <TareasGeneralesDelDia />
        </div>
      </PlanDelDiaProvider>
    </QueryClientProvider>,
  );

describe("Tarea AM y PM por persona", () => {
  it("lee lo guardado y guarda al salir de la casilla, con las dos juntas", async () => {
    s.getTareasDelDia.mockResolvedValue({
      personas: [{ person_id: 7, tareas_am: "Montar salón", tareas_pm: null }],
      generales: null,
    });
    s.guardarTareasDeLaPersona.mockResolvedValue({
      person_id: 7,
      tareas_am: "Montar salón",
      tareas_pm: "Lavar loza",
    });
    pintar(true);
    const am = await screen.findByDisplayValue("Montar salón");
    expect(am).toBeInTheDocument();
    const pms = screen.getAllByLabelText("Tarea PM");
    fireEvent.focus(pms[0]);
    fireEvent.change(pms[0], { target: { value: "  Lavar loza " } });
    // Escribir no guarda: guarda al salir.
    expect(s.guardarTareasDeLaPersona).not.toHaveBeenCalled();
    fireEvent.blur(pms[0]);
    await waitFor(() =>
      expect(s.guardarTareasDeLaPersona).toHaveBeenCalledWith(DIA, 7, {
        tareas_am: "Montar salón",
        tareas_pm: "Lavar loza",
      }),
    );
  });

  it("AM y luego PM de la misma persona se guardan en fila, nunca a la vez", async () => {
    s.getTareasDelDia.mockResolvedValue({ personas: [], generales: null });
    let soltar: () => void = () => {};
    s.guardarTareasDeLaPersona.mockImplementationOnce(
      () =>
        new Promise((ok) => {
          soltar = () => ok({ person_id: 7, tareas_am: "A", tareas_pm: null });
        }),
    );
    s.guardarTareasDeLaPersona.mockResolvedValue({
      person_id: 7,
      tareas_am: "A",
      tareas_pm: "B",
    });
    pintar(true);
    const [am] = await screen.findAllByLabelText("Tarea AM");
    const [pm] = screen.getAllByLabelText("Tarea PM");
    fireEvent.focus(am);
    fireEvent.change(am, { target: { value: "A" } });
    fireEvent.blur(am);
    fireEvent.focus(pm);
    fireEvent.change(pm, { target: { value: "B" } });
    fireEvent.blur(pm);
    await waitFor(() =>
      expect(s.guardarTareasDeLaPersona).toHaveBeenCalledTimes(1),
    );
    soltar();
    await waitFor(() =>
      expect(s.guardarTareasDeLaPersona).toHaveBeenCalledTimes(2),
    );
    expect(s.guardarTareasDeLaPersona).toHaveBeenLastCalledWith(DIA, 7, {
      tareas_am: "A",
      tareas_pm: "B",
    });
  });

  it("salir sin cambiar nada no llama al motor", async () => {
    s.getTareasDelDia.mockResolvedValue({ personas: [], generales: null });
    pintar(true);
    const ams = await screen.findAllByLabelText("Tarea AM");
    fireEvent.focus(ams[1]);
    fireEvent.blur(ams[1]);
    expect(s.guardarTareasDeLaPersona).not.toHaveBeenCalled();
  });

  it("sin el permiso de Personal se ven, sin casillas", async () => {
    s.getTareasDelDia.mockResolvedValue({
      personas: [{ person_id: 7, tareas_am: "Montar salón", tareas_pm: null }],
      generales: "Llega el bus a las 11",
    });
    pintar(false);
    expect(
      await screen.findByText("Montar salón", {
        selector: "span[data-no-imprimir]",
      }),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText("Tarea AM")).toBeNull();
    expect(screen.queryByLabelText("Tareas generales del día")).toBeNull();
    expect(
      screen.getByText("Llega el bus a las 11", { selector: "p" }),
    ).toBeInTheDocument();
  });
});

describe("Tareas generales del día", () => {
  it("guarda al salir; vaciarlas manda null", async () => {
    s.getTareasDelDia.mockResolvedValue({
      personas: [],
      generales: "Sacar mesas",
    });
    s.guardarTareasGenerales.mockResolvedValue({ generales: null });
    pintar(true);
    const caja = await screen.findByDisplayValue("Sacar mesas");
    fireEvent.focus(caja);
    fireEvent.change(caja, { target: { value: "   " } });
    fireEvent.blur(caja);
    await waitFor(() =>
      expect(s.guardarTareasGenerales).toHaveBeenCalledWith(DIA, null),
    );
  });
});

describe("La hoja impresa", () => {
  it("sale lo escrito; lo vacío, en blanco (sin «—» ni casillas)", async () => {
    s.getTareasDelDia.mockResolvedValue({
      personas: [{ person_id: 7, tareas_am: "Montar salón", tareas_pm: null }],
      generales: "Llega el bus a las 11",
    });
    pintar(true);
    await screen.findByDisplayValue("Montar salón");
    const html = cuerpoDeLaHoja(screen.getByTestId("hoja"));
    expect(html).not.toContain("<input");
    expect(html).not.toContain("<textarea");
    expect(html).not.toContain("—");
    expect(html).not.toContain('Tarea AM"');
    expect(html).toContain("Montar salón");
    expect(html).toContain("Llega el bus a las 11");
    expect(html).toContain("Tareas generales del día");
  });
});
