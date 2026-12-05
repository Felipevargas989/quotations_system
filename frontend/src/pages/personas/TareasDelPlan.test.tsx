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
    const am = await screen.findByDisplayValue("• Montar salón");
    expect(am).toBeInTheDocument();
    const pms = screen.getAllByLabelText("Tarea PM");
    fireEvent.focus(pms[0]);
    fireEvent.change(pms[0], { target: { value: "•   Lavar loza " } });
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
    const fila = await screen.findByText("• Montar salón", {
      selector: "span[data-no-imprimir] > span",
    });
    expect(fila).toBeInTheDocument();
    expect(screen.queryByLabelText("Tarea AM")).toBeNull();
    expect(screen.queryByLabelText("Agregar nota del día")).toBeNull();
    expect(screen.queryByLabelText("Eliminar nota")).toBeNull();
    expect(screen.getByText("Llega el bus a las 11")).toBeInTheDocument();
  });
});

describe("Cada tarea es una línea con su punto (05-12-2026)", () => {
  const casillaAM = async () => {
    s.getTareasDelDia.mockResolvedValue({
      personas: [{ person_id: 7, tareas_am: "Montar salón", tareas_pm: null }],
      generales: null,
    });
    s.guardarTareasDeLaPersona.mockResolvedValue({
      person_id: 7,
      tareas_am: null,
      tareas_pm: null,
    });
    pintar(true);
    const am = (await screen.findByDisplayValue(
      "• Montar salón",
    )) as HTMLTextAreaElement;
    fireEvent.focus(am);
    return am;
  };

  it("Enter agrega una línea con su punto y no guarda", async () => {
    const am = await casillaAM();
    am.setSelectionRange(am.value.length, am.value.length);
    fireEvent.keyDown(am, { key: "Enter" });
    expect(am.value).toBe("• Montar salón\n• ");
    fireEvent.change(am, {
      target: { value: "• Montar salón\n• Poner manteles" },
    });
    expect(s.guardarTareasDeLaPersona).not.toHaveBeenCalled();
    fireEvent.blur(am);
    await waitFor(() =>
      expect(s.guardarTareasDeLaPersona).toHaveBeenCalledWith(DIA, 7, {
        tareas_am: "Montar salón\nPoner manteles",
        tareas_pm: null,
      }),
    );
  });

  it("borrar junto al punto de una línea vacía la quita", async () => {
    const am = await casillaAM();
    am.setSelectionRange(am.value.length, am.value.length);
    fireEvent.keyDown(am, { key: "Enter" });
    expect(am.value).toBe("• Montar salón\n• ");
    am.setSelectionRange(am.value.length, am.value.length);
    fireEvent.keyDown(am, { key: "Backspace" });
    expect(am.value).toBe("• Montar salón");
  });

  it("con la línea en el tope (22) no se escribe más en ella", async () => {
    const am = await casillaAM();
    const llena = "x".repeat(22);
    fireEvent.change(am, { target: { value: `• ${llena}` } });
    expect(am.value).toBe(`• ${llena}`);
    am.setSelectionRange(am.value.length, am.value.length);
    // keyDown devuelve false cuando la casilla se niega a escribir.
    expect(fireEvent.keyDown(am, { key: "y" })).toBe(false);
    // Y lo que llega sin tecla (autocompletar, dictado) tampoco entra.
    fireEvent.change(am, { target: { value: `• ${llena}XYZ` } });
    expect(am.value).toBe(`• ${llena}`);
  });

  it("lo pegado que pasa del tope se parte en líneas por palabras", async () => {
    const am = await casillaAM();
    fireEvent.paste(am);
    fireEvent.change(am, {
      target: {
        value: "• Montar el salón grande con mesas redondas y manteles blancos",
      },
    });
    const lineas = am.value.split("\n");
    expect(lineas.length).toBeGreaterThan(1);
    for (const l of lineas) {
      expect(l.startsWith("• ")).toBe(true);
      expect(l.length - 2).toBeLessThanOrEqual(22);
    }
  });

  it("en la hoja sale una línea con su punto por tarea", async () => {
    s.getTareasDelDia.mockResolvedValue({
      personas: [
        {
          person_id: 7,
          tareas_am: "Montar salón\nPoner manteles\nRevisar baños",
          tareas_pm: null,
        },
      ],
      generales: null,
    });
    pintar(true);
    await screen.findByDisplayValue(/Revisar baños/);
    const html = cuerpoDeLaHoja(screen.getByTestId("hoja"));
    expect(html).toContain("• Montar salón");
    expect(html).toContain("• Poner manteles");
    expect(html).toContain("• Revisar baños");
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
  it("las tareas con su punto y las Notas del día con su cuadradito, sin casillas ni «—»", async () => {
    s.getTareasDelDia.mockResolvedValue({
      personas: [{ person_id: 7, tareas_am: "Montar salón", tareas_pm: null }],
      generales: "Llega el bus a las 11",
    });
    pintar(true);
    await screen.findByDisplayValue("• Montar salón");
    const html = cuerpoDeLaHoja(screen.getByTestId("hoja"));
    expect(html).not.toContain("<input");
    expect(html).not.toContain("<textarea");
    expect(html).not.toContain("<button");
    expect(html).not.toContain("—");
    expect(html).toContain("• Montar salón");
    expect(html).toContain("■");
    expect(html).toContain("Llega el bus a las 11");
    expect(html).toContain("Notas del día");
  });
});
