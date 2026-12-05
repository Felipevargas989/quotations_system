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

const sinGuardado = () =>
  s.guardarTareasDeLaPersona.mockResolvedValue({
    person_id: 7,
    tareas_am: null,
    tareas_pm: null,
  });

describe("Tarea AM y PM por persona: la pieza de notas de la ficha de cocina", () => {
  it("lee lo guardado: una tarea por línea, cada una con su «x»", async () => {
    s.getTareasDelDia.mockResolvedValue({
      personas: [
        {
          person_id: 7,
          tareas_am: "Montar salón\nPoner manteles",
          tareas_pm: null,
        },
      ],
      generales: null,
    });
    pintar(true);
    expect(await screen.findByText("Montar salón")).toBeInTheDocument();
    expect(screen.getByText("Poner manteles")).toBeInTheDocument();
    expect(
      screen.getByLabelText("Eliminar «Montar salón»"),
    ).toBeInTheDocument();
  });

  it("Enter agrega la tarea al final y guarda al tiro, con la otra columna intacta", async () => {
    s.getTareasDelDia.mockResolvedValue({
      personas: [
        { person_id: 7, tareas_am: "Montar salón", tareas_pm: "Lavar" },
      ],
      generales: null,
    });
    sinGuardado();
    pintar(true);
    await screen.findByText("Montar salón");
    const am = screen.getAllByLabelText("Tarea AM")[0];
    fireEvent.change(am, { target: { value: "Poner manteles" } });
    fireEvent.keyDown(am, { key: "Enter" });
    await waitFor(() =>
      expect(s.guardarTareasDeLaPersona).toHaveBeenCalledWith(DIA, 7, {
        tareas_am: "Montar salón\nPoner manteles",
        tareas_pm: "Lavar",
      }),
    );
    expect(am).toHaveValue("");
  });

  it("la «x» quita esa tarea; sin ninguna, se manda null", async () => {
    s.getTareasDelDia.mockResolvedValue({
      personas: [{ person_id: 7, tareas_am: "Montar salón", tareas_pm: null }],
      generales: null,
    });
    sinGuardado();
    pintar(true);
    fireEvent.click(await screen.findByLabelText("Eliminar «Montar salón»"));
    await waitFor(() =>
      expect(s.guardarTareasDeLaPersona).toHaveBeenCalledWith(DIA, 7, {
        tareas_am: null,
        tareas_pm: null,
      }),
    );
  });

  it("tope de 48 caracteres por tarea: lo que pasa no entra", async () => {
    s.getTareasDelDia.mockResolvedValue({ personas: [], generales: null });
    pintar(true);
    const am = (await screen.findAllByLabelText("Tarea AM"))[0];
    expect(am).toHaveAttribute("maxLength", "48");
    fireEvent.change(am, { target: { value: "x".repeat(48) } });
    fireEvent.change(am, { target: { value: "x".repeat(49) } });
    expect(am).toHaveValue("x".repeat(48));
    // Lo pegado de una vez entra hasta donde cabe.
    fireEvent.change(am, { target: { value: "" } });
    fireEvent.change(am, { target: { value: "y".repeat(60) } });
    expect(am).toHaveValue("y".repeat(48));
  });

  it("dos tareas seguidas de la misma persona se guardan en fila, nunca a la vez", async () => {
    s.getTareasDelDia.mockResolvedValue({ personas: [], generales: null });
    let soltar: () => void = () => {};
    s.guardarTareasDeLaPersona.mockImplementationOnce(
      () =>
        new Promise((ok) => {
          soltar = () => ok({ person_id: 7, tareas_am: "A", tareas_pm: null });
        }),
    );
    sinGuardado();
    pintar(true);
    const [am] = await screen.findAllByLabelText("Tarea AM");
    const [pm] = screen.getAllByLabelText("Tarea PM");
    fireEvent.change(am, { target: { value: "A" } });
    fireEvent.keyDown(am, { key: "Enter" });
    fireEvent.change(pm, { target: { value: "B" } });
    fireEvent.keyDown(pm, { key: "Enter" });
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

  it("sin el permiso de Personal se ven, sin «x» ni casillas", async () => {
    s.getTareasDelDia.mockResolvedValue({
      personas: [{ person_id: 7, tareas_am: "Montar salón", tareas_pm: null }],
      generales: "Llega el bus",
    });
    pintar(false);
    expect(await screen.findByText("Montar salón")).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByLabelText(/Eliminar/)).toBeNull();
  });
});

describe("Notas del día: la misma pieza que «Notas del evento»", () => {
  it("se llama «Notas del día»; Enter o «+ Agregar» agrega y guarda", async () => {
    s.getTareasDelDia.mockResolvedValue({
      personas: [],
      generales: "Sacar mesas",
    });
    s.guardarTareasGenerales.mockResolvedValue({ generales: null });
    pintar(true);
    expect(await screen.findByText("Notas del día")).toBeInTheDocument();
    expect(await screen.findByText("Sacar mesas")).toBeInTheDocument();
    const caja = screen.getByPlaceholderText(
      /Agregar nota \(ej: revisar baños/,
    );
    fireEvent.change(caja, { target: { value: "Llega el hielo" } });
    fireEvent.click(screen.getByText("+ Agregar"));
    await waitFor(() =>
      expect(s.guardarTareasGenerales).toHaveBeenCalledWith(
        DIA,
        "Sacar mesas\nLlega el hielo",
      ),
    );
  });

  it("la «x» borra la nota; sin ninguna se manda null", async () => {
    s.getTareasDelDia.mockResolvedValue({
      personas: [],
      generales: "Sacar mesas",
    });
    s.guardarTareasGenerales.mockResolvedValue({ generales: null });
    pintar(true);
    await screen.findByText("Sacar mesas");
    fireEvent.click(screen.getByLabelText("Eliminar nota"));
    await waitFor(() =>
      expect(s.guardarTareasGenerales).toHaveBeenCalledWith(DIA, null),
    );
  });
});

describe("La hoja impresa", () => {
  it("sale la lista con su cuadradito, sin «x», casillas ni «—»", async () => {
    s.getTareasDelDia.mockResolvedValue({
      personas: [{ person_id: 7, tareas_am: "Montar salón", tareas_pm: null }],
      generales: "Llega el bus a las 11",
    });
    pintar(true);
    await screen.findByText("Montar salón");
    const html = cuerpoDeLaHoja(screen.getByTestId("hoja"));
    expect(html).not.toContain("<input");
    expect(html).not.toContain("<textarea");
    expect(html).not.toContain("<button");
    expect(html).not.toContain("—");
    expect(html).toContain("Montar salón");
    expect(html).toContain("■");
    expect(html).toContain("Llega el bus a las 11");
    expect(html).toContain("Notas del día");
  });

  it("cada tarea con el mismo ancho fijo que en pantalla (150 px)", async () => {
    s.getTareasDelDia.mockResolvedValue({
      personas: [{ person_id: 7, tareas_am: "Montar salón", tareas_pm: null }],
      generales: null,
    });
    pintar(true);
    const t = await screen.findByText("Montar salón");
    expect(t).toHaveStyle({ width: "150px" });
    expect(cuerpoDeLaHoja(screen.getByTestId("hoja"))).toContain(
      "width: 150px",
    );
  });
});
