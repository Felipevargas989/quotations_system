// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RECEPTOR_VACIO } from "../postventa/facturacion/datosDeLaFactura";
import EmisionDeSeleccionadas from "./EmisionDeSeleccionadas";
import type { FilaParaEmitir } from "./tanda";

// §9.77 y §9.80: la ventana de «Emitir seleccionadas», la misma en Cabañas
// y en Recepción.

vi.mock("../../components/toast/Toast", () => ({
  toast: { error: vi.fn(), success: vi.fn(), warn: vi.fn() },
}));
vi.mock("../postventa/facturacion/CamposDelReceptor", () => ({
  default: ({
    onLlenar,
  }: {
    onLlenar: (d: { rut: string; razon_social: string }) => void;
  }) => (
    <button
      type="button"
      onClick={() =>
        onLlenar({ rut: "76123456-7", razon_social: "Valle del Sol SpA" })
      }
    >
      Llenar con el RUT
    </button>
  ),
}));

const fila = (
  id: string,
  numero: string,
  correo: string | null,
  monto: number,
  fija: string | null = null,
): FilaParaEmitir => ({
  id,
  titulo: `Cabaña ${numero}`,
  detalle: `VDSQ-${id}`,
  quien: `Huésped ${numero}`,
  monto,
  inicial: {
    tipo: "boleta",
    medio: fija ? "efectivo" : "",
    correo: correo ?? "",
    receptor: RECEPTOR_VACIO,
  },
  fija,
});

const FILAS = [
  fila("1", "3", "uno@correo.cl", 80000),
  fila("2", "5", null, 150000),
  fila("3", "7", "tres@correo.cl", 60000),
];

const emitirUna = vi.fn();
const abrir = (solicita = false, onCambio = vi.fn(), filas = FILAS) =>
  render(
    <EmisionDeSeleccionadas
      filas={filas}
      solicita={solicita}
      fuente="Aloha"
      emitirUna={emitirUna}
      onCerrar={vi.fn()}
      onCambio={onCambio}
    />,
  );

const aLasQueFaltan = (medio: string) => {
  fireEvent.click(
    within(
      screen.getByRole("group", { name: "Medio para las que faltan" }),
    ).getByRole("button", { name: /Elegir medio/ }),
  );
  fireEvent.click(
    screen.getByRole("button", { name: new RegExp(`^${medio}`) }),
  );
};

afterEach(() => {
  cleanup();
  emitirUna.mockReset();
});

describe("«Emitir seleccionadas»", () => {
  it("sin medio, ninguna está lista; con «medio para las que faltan», la sin correo queda en ámbar y fuera de la cuenta", () => {
    abrir();
    expect(
      screen.getByText("¿Emitir 0 documentos por $0?"),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Sí, emitir/ })).toBeDisabled();
    aLasQueFaltan("Débito");
    expect(
      screen.getByText("¿Emitir 2 boletas por $140.000?"),
    ).toBeInTheDocument();
    const sinCorreo = screen.getByTestId("tanda-2");
    expect(sinCorreo).toHaveClass("bg-amber-50");
    expect(within(sinCorreo).getByText("Falta el correo")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Correo de Cabaña 5"), {
      target: { value: "dos@correo.cl" },
    });
    expect(
      screen.getByText("¿Emitir 3 boletas por $290.000?"),
    ).toBeInTheDocument();
    expect(sinCorreo).not.toHaveClass("bg-amber-50");
  });

  it("la fila sin correo no se emite; las otras salen con su N°", async () => {
    emitirUna
      .mockResolvedValueOnce({ como: "emitida", folio: 101 })
      .mockResolvedValueOnce({ como: "emitida", folio: 102 });
    const onCambio = vi.fn();
    abrir(false, onCambio);
    aLasQueFaltan("Efectivo");
    fireEvent.click(
      screen.getByRole("button", { name: "Sí, emitir 2 boletas" }),
    );
    await screen.findByText("Emitir seleccionadas: resultado");
    expect(emitirUna.mock.calls.map((c) => c[0])).toEqual(["1", "3"]);
    expect(
      within(screen.getByTestId("tanda-1")).getByText("N° 101"),
    ).toBeInTheDocument();
    expect(
      within(screen.getByTestId("tanda-3")).getByText("N° 102"),
    ).toBeInTheDocument();
    expect(onCambio).toHaveBeenCalled();
  });

  it("la que falla dice por qué y las siguientes no se mandan", async () => {
    emitirUna.mockRejectedValueOnce(
      new Error("Esta reserva no tiene nada por boletear"),
    );
    abrir();
    aLasQueFaltan("Efectivo");
    fireEvent.change(screen.getByLabelText("Correo de Cabaña 5"), {
      target: { value: "dos@correo.cl" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Sí, emitir 3 boletas" }),
    );
    await waitFor(() =>
      expect(
        within(screen.getByTestId("tanda-1")).getByText(/No salió/),
      ).toBeInTheDocument(),
    );
    expect(emitirUna).toHaveBeenCalledTimes(1);
    expect(within(screen.getByTestId("tanda-3")).queryByText(/N°/)).toBeNull();
  });

  it("recepción solicita: «Sí, solicitar» y cada una queda «Solicitada»", async () => {
    emitirUna.mockResolvedValue({ como: "solicitada" });
    abrir(true);
    aLasQueFaltan("Transferencia");
    fireEvent.click(
      screen.getByRole("button", { name: "Sí, solicitar 2 boletas" }),
    );
    await screen.findByText("Solicitar seleccionadas: resultado");
    expect(screen.getAllByText("Solicitada")).toHaveLength(2);
  });

  it("§9.80: una fila pasa a factura ahí mismo y no sale hasta tener el RUT", async () => {
    emitirUna.mockResolvedValue({ como: "emitida", folio: 400 });
    abrir();
    aLasQueFaltan("Débito");
    fireEvent.click(
      within(
        screen.getByRole("group", { name: "Documento de Cabaña 3" }),
      ).getByRole("button", { name: "Factura" }),
    );
    expect(
      within(screen.getByTestId("tanda-1")).getByText(
        "Falta el RUT y la razón social",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText("¿Emitir 1 boleta por $60.000?"),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Llenar con el RUT" }));
    expect(
      screen.getByText("¿Emitir 1 boleta y 1 factura por $140.000?"),
    ).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Sí, emitir 1 boleta y 1 factura" }),
    );
    await screen.findByText("Emitir seleccionadas: resultado");
    expect(emitirUna).toHaveBeenCalledWith(
      "1",
      expect.objectContaining({
        tipo: "factura",
        receptor: expect.objectContaining({ rut: "76123456-7" }),
      }),
    );
  });

  it("§9.80: la fila fija (lo que pidió recepción) sale tal como está, sin elegir nada", () => {
    abrir(false, vi.fn(), [
      fila(
        "9",
        "1",
        "nueve@correo.cl",
        30000,
        "Sale tal como la pidió recepción",
      ),
    ]);
    expect(
      screen.queryByRole("group", { name: "Documento de Cabaña 1" }),
    ).toBeNull();
    expect(
      screen.queryByRole("group", { name: "Medio para las que faltan" }),
    ).toBeNull();
    expect(
      screen.getByRole("button", { name: "Sí, emitir 1 boleta" }),
    ).toBeEnabled();
  });

  const conMedio = (f: FilaParaEmitir, medio: "debito" | "credito") => ({
    ...f,
    inicial: { ...f.inicial, medio },
  });

  it("§9.94: cada venta sale con el medio que anotó recepción; si todas lo traen, no hay nada que llenar", async () => {
    emitirUna.mockResolvedValue({ como: "emitida", folio: 1 });
    abrir(false, vi.fn(), [
      conMedio(FILAS[0], "debito"),
      conMedio(FILAS[2], "credito"),
    ]);
    expect(
      screen.queryByRole("group", { name: "Medio para las que faltan" }),
    ).toBeNull();
    expect(screen.getByTestId("por-medio")).toHaveTextContent(
      "Débito (1): $80.000Crédito (1): $60.000",
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Sí, emitir 2 boletas" }),
    );
    await screen.findByText("Emitir seleccionadas: resultado");
    expect(emitirUna.mock.calls.map((c) => c[1].medio)).toEqual([
      "debito",
      "credito",
    ]);
  });

  it("§9.94: llenar las que faltan no toca la que ya trae medio ni la elegida a mano", () => {
    abrir(false, vi.fn(), [
      conMedio(FILAS[0], "credito"),
      fila("2", "5", "dos@correo.cl", 150000),
      FILAS[2],
    ]);
    const medio = (n: string) =>
      screen.getByRole("group", { name: `Medio de Cabaña ${n}` });
    const elegir = (n: string, m: string) => {
      fireEvent.click(within(medio(n)).getAllByRole("button")[0]);
      const opcion = screen
        .getAllByRole("button", { name: new RegExp(`^${m}`) })
        .find((b) => !b.hasAttribute("aria-haspopup"));
      fireEvent.click(opcion!);
    };
    elegir("5", "Efectivo");
    aLasQueFaltan("Débito");
    expect(medio("3")).toHaveTextContent("Crédito");
    expect(medio("5")).toHaveTextContent("Efectivo");
    expect(medio("7")).toHaveTextContent("Débito");
    expect(screen.queryByText(/Venía en/)).toBeNull();
    elegir("3", "Débito");
    expect(
      within(medio("3")).getByText("Venía en Crédito"),
    ).toBeInTheDocument();
  });

  it("§9.81: sin correo, la fila muestra el teléfono del huésped para pedírselo", () => {
    abrir(false, vi.fn(), [
      { ...fila("2", "5", null, 150000), telefono: "+56 9 9318 8569" },
      {
        ...fila("1", "3", "uno@correo.cl", 80000),
        telefono: "+56 9 1111 1111",
      },
    ]);
    expect(
      screen.getByText("Tel. +56 9 9318 8569: pídele el correo"),
    ).toBeInTheDocument();
    expect(screen.queryByText(/\+56 9 1111 1111/)).toBeNull();
  });

  it("§9.81: la fila con revisión (Eventos) se abre bajo ella y solo sale aprobada", async () => {
    const porRevisar: FilaParaEmitir = {
      ...fila("a", "1", "a@correo.cl", 100000, "Se corrige en «Revisar»"),
      titulo: "#501",
      medioTexto: "Crédito a 30 días",
      revision: { estado: "por_revisar" },
    };
    const aprobada: FilaParaEmitir = {
      ...fila("b", "2", "b@correo.cl", 50000, "Se corrige en «Revisar»"),
      titulo: "#502",
      inicial: { ...porRevisar.inicial, tipo: "factura" },
      revision: { estado: "aprobada" },
    };
    const onAbrir = vi.fn();
    emitirUna.mockResolvedValue({ como: "emitida", folio: 50 });
    render(
      <EmisionDeSeleccionadas
        filas={[porRevisar, aprobada]}
        fuente="los documentos aprobados"
        emitirUna={emitirUna}
        onCerrar={vi.fn()}
        onCambio={vi.fn()}
        panelDe={(id) => <p>Panel de {id}</p>}
        abierta="a"
        onAbrir={onAbrir}
      />,
    );
    expect(screen.getByText("Panel de a")).toBeInTheDocument();
    expect(screen.queryByText("Panel de b")).toBeNull();
    expect(screen.getByText("Crédito a 30 días")).toBeInTheDocument();
    expect(
      screen.getByText("¿Emitir 1 factura por $50.000?"),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Aprobada/ }));
    expect(onAbrir).toHaveBeenCalledWith("b");
    fireEvent.click(screen.getByRole("button", { name: /Revisar/ }));
    expect(onAbrir).toHaveBeenCalledWith(null);
    fireEvent.click(
      screen.getByRole("button", { name: "Sí, emitir 1 factura" }),
    );
    await screen.findByText("Emitir seleccionadas: resultado");
    expect(emitirUna).toHaveBeenCalledTimes(1);
    expect(emitirUna.mock.calls[0][0]).toBe("b");
  });

  it("11-12-2026: la #481 (razón social y correo largos) cabe en la ventana, antes y después de emitir", async () => {
    const RAZON = "Corporación Centro de Formación Técnica Santo Tomás";
    const CORREO = "bgarrido.administracion@santotomas.cl";
    const oc: FilaParaEmitir = {
      ...fila("oc", "1", CORREO, 1719500, "Se corrige en «Revisar»"),
      titulo: "#481 · OC 33000132942",
      detalle: "Instituto Profesional Santo Tomás",
      quien: RAZON,
      inicial: {
        tipo: "factura",
        medio: "",
        correo: CORREO,
        receptor: RECEPTOR_VACIO,
      },
      medioTexto: "Crédito a 30 días",
      revision: { estado: "aprobada" },
    };
    emitirUna.mockResolvedValue({ como: "emitida", folio: 1520 });
    render(
      <EmisionDeSeleccionadas
        filas={[oc]}
        fuente="los documentos aprobados"
        emitirUna={emitirUna}
        onCerrar={vi.fn()}
        onCambio={vi.fn()}
        panelDe={() => null}
      />,
    );
    const revisar = () => {
      const tabla = screen.getByTestId("tabla-de-la-tanda");
      // Ancho fijo y sin barra de desplazamiento: seis columnas repartidas.
      expect(tabla).toHaveClass("w-full", "table-fixed");
      expect(tabla.parentElement?.className).not.toMatch(/overflow-x/);
      expect(tabla.querySelectorAll("col")).toHaveLength(6);
      expect(within(tabla).getAllByRole("columnheader")).toHaveLength(6);
      // Lo largo se recorta y se lee entero al pasar el mouse.
      const razon = within(tabla).getByText(RAZON);
      expect(razon).toHaveClass("truncate");
      expect(razon).toHaveAttribute("title", RAZON);
      // El correo va bajo «A quién», en la misma celda.
      const correo = within(tabla).getByText(CORREO);
      expect(correo).toHaveAttribute("title", CORREO);
      expect(correo.closest("td")).toBe(razon.closest("td"));
      // El monto no se parte.
      expect(within(tabla).getByText("$1.719.500")).toHaveClass(
        "whitespace-nowrap",
      );
    };
    revisar();
    fireEvent.click(
      screen.getByRole("button", { name: "Sí, emitir 1 factura" }),
    );
    await screen.findByText("Emitir seleccionadas: resultado");
    revisar();
    // El resultado de la fila queda en su columna, la última.
    const celdas = screen.getByTestId("tanda-oc").querySelectorAll("td");
    expect(celdas).toHaveLength(6);
    expect(celdas[5]).toHaveTextContent("N° 1520");
  });
});
