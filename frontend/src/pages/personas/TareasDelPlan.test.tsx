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
import { SANGRIA } from "./tareasEnLineas";
import {
  CeldasDeTareas,
  PlanDelDiaProvider,
  TareasGeneralesDelDia,
} from "./TareasDelPlan";
import type { EnVivo } from "./planDelDia";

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

const pintar = (puedeEditar: boolean, vivo?: EnVivo) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <PlanDelDiaProvider value={{ dia: DIA, puedeEditar, vivo }}>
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

  it("una tarea de 30 ocupa 2 líneas con un solo punto", async () => {
    const am = await casillaAM();
    fireEvent.change(am, {
      target: { value: "• Montar mesas y sillas del hall" },
    });
    expect(am.value).toBe(`• Montar mesas y sillas\n${SANGRIA}del hall`);
    expect(am.value.match(/•/g)).toHaveLength(1);
    fireEvent.blur(am);
    await waitFor(() =>
      expect(s.guardarTareasDeLaPersona).toHaveBeenCalledWith(DIA, 7, {
        tareas_am: "Montar mesas y sillas del hall",
        tareas_pm: null,
      }),
    );
  });

  it("con 44 se llenan las 2 líneas, no entra nada más y Enter abre otra tarea", async () => {
    const am = await casillaAM();
    const llena = "Revisar baños y duchas antes de las 15 horas";
    fireEvent.change(am, { target: { value: `• ${llena}` } });
    const dosLineas = `• Revisar baños y duchas\n${SANGRIA}antes de las 15 horas`;
    expect(am.value).toBe(dosLineas);
    am.setSelectionRange(am.value.length, am.value.length);
    // keyDown devuelve false cuando la casilla se niega a escribir.
    expect(fireEvent.keyDown(am, { key: "y" })).toBe(false);
    // Y lo que llega sin tecla (autocompletar, dictado) tampoco entra.
    fireEvent.change(am, { target: { value: `${dosLineas}XYZ` } });
    expect(am.value).toBe(dosLineas);
    // Enter: otra tarea con su punto.
    am.setSelectionRange(am.value.length, am.value.length);
    fireEvent.keyDown(am, { key: "Enter" });
    expect(am.value).toBe(`${dosLineas}\n• `);
  });

  it("borrar al inicio de la 2.ª línea la sube a la 1.ª (sin punto nuevo)", async () => {
    const am = await casillaAM();
    fireEvent.change(am, {
      target: { value: "• Montar mesas y sillas del hall" },
    });
    const inicio = am.value.indexOf("del");
    am.setSelectionRange(inicio, inicio);
    fireEvent.keyDown(am, { key: "Backspace" });
    // El espacio del corte se borra: «sillasdel» ya no cabe en la 1.ª.
    expect(am.value).toBe(`• Montar mesas y\n${SANGRIA}sillasdel hall`);
  });

  it("lo pegado que no cabe se parte en tareas por palabras", async () => {
    const am = await casillaAM();
    fireEvent.paste(am);
    fireEvent.change(am, {
      target: {
        value:
          "• Montar el salón grande con mesas redondas y manteles blancos para la cena",
      },
    });
    const lineas = am.value.split("\n");
    expect(lineas.filter((l) => l.startsWith("• ")).length).toBeGreaterThan(1);
    for (const l of lineas) expect(l.length - 2).toBeLessThanOrEqual(22);
  });

  it("en la hoja sale una línea con su punto por tarea", async () => {
    s.getTareasDelDia.mockResolvedValue({
      personas: [
        {
          person_id: 7,
          tareas_am: "Montar salón\nPoner manteles\nRevisar baños",
          tareas_pm: "Montar mesas y sillas del hall",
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
    // La tarea de 2 líneas, cortada igual que en la casilla y con un punto.
    expect(html).toContain("• Montar mesas y sillas</span>");
    expect(html).toContain(`>${SANGRIA}del hall</span>`);
    expect(html).not.toContain("• del hall");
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

describe("En vivo (06-12-2026, doc 10 §23)", () => {
  const vivoDePrueba = (o: Partial<EnVivo> = {}): EnVivo => ({
    ocupadas: {},
    textos: {},
    presentes: [],
    enfocar: vi.fn(),
    teclear: vi.fn(),
    guardado: vi.fn(),
    ...o,
  });

  it("la casilla donde escribe otro muestra su nombre y su texto, y no se puede tocar", async () => {
    s.getTareasDelDia.mockResolvedValue({ personas: [], generales: null });
    pintar(
      true,
      vivoDePrueba({
        ocupadas: { "7:AM": { nombre: "Camila" } },
        textos: { "7:AM": "Mesa 4" },
      }),
    );
    expect(
      await screen.findByText("✎ Camila escribiendo…"),
    ).toBeInTheDocument();
    expect(screen.getAllByText(/Mesa 4/).length).toBeGreaterThan(0);
    // Solo queda la Tarea AM de la otra persona para escribir.
    expect(screen.getAllByLabelText("Tarea AM")).toHaveLength(1);
    expect(screen.getAllByLabelText("Tarea PM")).toHaveLength(2);
  });

  it("lo que escribe otro se ve en la casilla libre, letra por letra", async () => {
    s.getTareasDelDia.mockResolvedValue({ personas: [], generales: null });
    pintar(true, vivoDePrueba({ textos: { "8:PM": "Lavar loza" } }));
    expect(await screen.findByDisplayValue("• Lavar loza")).toBeInTheDocument();
  });

  it("avisa dónde estás, lo que tecleas y que guardaste", async () => {
    s.getTareasDelDia.mockResolvedValue({ personas: [], generales: null });
    s.guardarTareasDeLaPersona.mockResolvedValue({
      person_id: 7,
      tareas_am: null,
      tareas_pm: "Hielo",
    });
    const vivo = vivoDePrueba();
    pintar(true, vivo);
    const [pm] = await screen.findAllByLabelText("Tarea PM");
    fireEvent.focus(pm);
    expect(vivo.enfocar).toHaveBeenCalledWith("7:PM");
    fireEvent.change(pm, { target: { value: "Hielo" } });
    expect(vivo.teclear).toHaveBeenCalledWith(
      "7:PM",
      expect.stringContaining("Hielo"),
    );
    fireEvent.blur(pm);
    expect(vivo.enfocar).toHaveBeenLastCalledWith(null);
    await waitFor(() => expect(vivo.guardado).toHaveBeenCalledWith("7"));
  });
});
