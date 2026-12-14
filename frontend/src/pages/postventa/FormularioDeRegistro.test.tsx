// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { toast } from "../../components/toast/Toast";
import * as pagos from "../../services/payments.service";
import FormularioDeRegistro, {
  type CamposDelRegistro,
} from "./FormularioDeRegistro";

// BELIA LEE EL COMPROBANTE EN «REGISTRAR PAGO» (doc 20 §27, 10-12-2026).

vi.mock("../../services/payments.service", () => ({
  leerComprobante: vi.fn(),
}));
vi.mock("../../components/toast/Toast", () => ({
  toast: { success: vi.fn(), error: vi.fn(), warn: vi.fn() },
}));
const leer = vi.mocked(pagos.leerComprobante);

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function Pantalla({
  saldo = 2000000,
  lee = true,
}: {
  readonly saldo?: number;
  readonly lee?: boolean;
}) {
  const [campos, setCampos] = useState<CamposDelRegistro>({
    monto: 0,
    fecha: "2026-12-10",
    medio: "Transferencia",
    notas: "",
    archivo: null,
  });
  return (
    <>
      <FormularioDeRegistro
        tono="pago"
        titulo="Registrar pago"
        campos={campos}
        onCampos={setCampos}
        maximo={saldo}
        ayudaMonto="Saldo pendiente"
        textoBoton="Registrar"
        valido
        guardando={false}
        error={null}
        onGuardar={() => {}}
        onCerrar={() => {}}
        leerComprobante={lee ? { quotationId: "q1", saldo } : undefined}
      />
      <output data-testid="campos">
        {`${campos.monto}|${campos.fecha}|${campos.medio}`}
      </output>
    </>
  );
}

const elegir = (container: HTMLElement) => {
  const input = container.querySelector(
    'input[type="file"]',
  ) as HTMLInputElement;
  const archivo = new File(["x"], "comprobante.jpg", { type: "image/jpeg" });
  fireEvent.change(input, { target: { files: [archivo] } });
};

describe("FormularioDeRegistro con BelIA", () => {
  it("llena monto, fecha y medio marcados, y no guarda nada", async () => {
    leer.mockResolvedValue({
      propuesta: { monto: 1376000, fecha: "2026-12-01", medio: "Cheque" },
      avisos: [],
    });
    const { container } = render(<Pantalla />);
    elegir(container);
    await waitFor(() =>
      expect(screen.getByTestId("campos")).toHaveTextContent(
        "1376000|2026-12-01|Cheque",
      ),
    );
    expect(leer).toHaveBeenCalledWith(expect.any(File), "q1");
    expect(screen.getAllByText("BelIA lo leyó")).toHaveLength(3);
    expect(
      screen.getByText(/nada se guarda hasta que confirmes/),
    ).toBeInTheDocument();
  });

  it("no pisa el monto escrito a mano", async () => {
    leer.mockResolvedValue({
      propuesta: { monto: 1376000, fecha: "2026-12-01", medio: null },
      avisos: [],
    });
    const { container } = render(<Pantalla />);
    const monto = container.querySelector(
      "input.text-right",
    ) as HTMLInputElement;
    fireEvent.change(monto, { target: { value: "500000" } });
    elegir(container);
    await waitFor(() =>
      expect(screen.getByTestId("campos")).toHaveTextContent(
        "500000|2026-12-01|Transferencia",
      ),
    );
    expect(screen.getAllByText("BelIA lo leyó")).toHaveLength(1);
  });

  it("si supera el saldo avisa en ámbar sin recortar", async () => {
    leer.mockResolvedValue({
      propuesta: { monto: 300000, fecha: null, medio: null },
      avisos: [],
    });
    const { container } = render(<Pantalla saldo={122700} />);
    elegir(container);
    await waitFor(() =>
      expect(screen.getByText(/revisa el monto/)).toBeInTheDocument(),
    );
    expect(screen.getByTestId("campos")).toHaveTextContent("300000|");
  });

  it("si la IA falla, un aviso suave y sigue a mano", async () => {
    leer.mockRejectedValue(new Error("sin cupo"));
    const { container } = render(<Pantalla />);
    elegir(container);
    await waitFor(() =>
      expect(toast.warn).toHaveBeenCalledWith(
        "No pude leer el comprobante; llena los datos a mano.",
      ),
    );
    expect(screen.getByTestId("campos")).toHaveTextContent(
      "0|2026-12-10|Transferencia",
    );
  });
});

// EL COMPROBANTE PRIMERO (Felipe, 11-12-2026; doc 20 §27.1): mientras BelIA
// lee, el resto queda achurado y sin escribirse ni enviarse; se suelta
// siempre y lo leído se puede corregir.
describe("El comprobante primero", () => {
  const monto = (c: HTMLElement) =>
    c.querySelector("input.text-right") as HTMLInputElement;
  const registrar = () => screen.getByRole("button", { name: "Registrar" });
  const ordenDe = (c: HTMLElement) => {
    const texto = c.textContent ?? "";
    return texto.indexOf("Comprobante") < texto.indexOf("Monto");
  };

  it("en pagos el comprobante va arriba; en reembolsos sigue abajo", () => {
    const { container, unmount } = render(<Pantalla />);
    expect(ordenDe(container)).toBe(true);
    unmount();
    const otro = render(<Pantalla lee={false} />);
    expect(ordenDe(otro.container)).toBe(false);
  });

  it("mientras lee todo queda bloqueado; al terminar se carga y se corrige", async () => {
    let responder!: (v: Awaited<ReturnType<typeof leer>>) => void;
    leer.mockReturnValue(new Promise((r) => (responder = r)));
    const { container } = render(<Pantalla />);
    elegir(container);
    await waitFor(() =>
      expect(screen.getByText(/BelIA está leyendo/)).toBeInTheDocument(),
    );
    expect(monto(container)).toBeDisabled();
    expect(container.querySelector('input[type="date"]')).toBeDisabled();
    expect(container.querySelector("fieldset")).toHaveAttribute(
      "aria-busy",
      "true",
    );
    expect(registrar()).toBeDisabled();

    responder({
      propuesta: { monto: 1376000, fecha: "2026-12-01", medio: "Cheque" },
      avisos: [],
    });
    await waitFor(() => expect(monto(container)).not.toBeDisabled());
    expect(registrar()).not.toBeDisabled();
    expect(screen.getByTestId("campos")).toHaveTextContent(
      "1376000|2026-12-01|Cheque",
    );
    // Lo leído se corrige a mano.
    fireEvent.change(monto(container), { target: { value: "1300000" } });
    expect(screen.getByTestId("campos")).toHaveTextContent(
      "1300000|2026-12-01|Cheque",
    );
  });

  it("si la lectura falla, se desbloquea y lo dice", async () => {
    leer.mockRejectedValue(new Error("503"));
    const { container } = render(<Pantalla />);
    elegir(container);
    await waitFor(() => expect(toast.warn).toHaveBeenCalled());
    expect(monto(container)).not.toBeDisabled();
    expect(registrar()).not.toBeDisabled();
  });

  it("si no es un comprobante, se desbloquea y avisa", async () => {
    leer.mockResolvedValue({
      propuesta: { monto: null, fecha: null, medio: null },
      avisos: [],
    });
    const { container } = render(<Pantalla />);
    elegir(container);
    await waitFor(() =>
      expect(
        screen.getByText(/no encontró monto, fecha ni medio/),
      ).toBeInTheDocument(),
    );
    expect(monto(container)).not.toBeDisabled();
  });

  it("si tarda demasiado, se suelta a los 15 s y la respuesta tardía no pisa", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      let responder!: (v: Awaited<ReturnType<typeof leer>>) => void;
      leer.mockReturnValue(new Promise((r) => (responder = r)));
      const { container } = render(<Pantalla />);
      elegir(container);
      await waitFor(() => expect(monto(container)).toBeDisabled());
      await vi.advanceTimersByTimeAsync(15000);
      await waitFor(() => expect(monto(container)).not.toBeDisabled());
      expect(toast.warn).toHaveBeenCalledWith(
        "BelIA tardó demasiado; llena los datos a mano.",
      );
      fireEvent.change(monto(container), { target: { value: "70000" } });
      responder({
        propuesta: { monto: 1376000, fecha: "2026-12-01", medio: "Cheque" },
        avisos: [],
      });
      await vi.advanceTimersByTimeAsync(10);
      expect(screen.getByTestId("campos")).toHaveTextContent(
        "70000|2026-12-10|Transferencia",
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it("efectivo se registra sin adjuntar nada", () => {
    const { container } = render(<Pantalla />);
    expect(monto(container)).not.toBeDisabled();
    expect(registrar()).not.toBeDisabled();
    expect(leer).not.toHaveBeenCalled();
  });
});

// EL VOUCHER CON PROPINA (Felipe, 11-12-2026; doc 20 §27.2). Vouchers
// inventados, sin datos de ninguna tarjeta real.
describe("Voucher de tarjeta con propina", () => {
  it("el monto es la cuota y la línea dice qué propina se descontó", async () => {
    leer.mockResolvedValue({
      propuesta: {
        monto: 50000,
        fecha: "2026-12-09",
        medio: "Tarjeta",
        voucher: { propina: 5000, total: 55000, tarjeta: "Débito" },
      },
      avisos: [],
    });
    const { container } = render(<Pantalla />);
    elegir(container);
    await waitFor(() =>
      expect(screen.getByTestId("campos")).toHaveTextContent(
        "50000|2026-12-09|Tarjeta",
      ),
    );
    const linea = screen.getByTestId("linea-del-voucher");
    expect(linea).toHaveTextContent(
      "Voucher de $55.000: se descontó la propina de $5.000.",
    );
  });

  it("sin propina no muestra la línea", async () => {
    leer.mockResolvedValue({
      propuesta: {
        monto: 120000,
        fecha: "2026-12-09",
        medio: "Tarjeta",
        voucher: { propina: 0, total: 120000, tarjeta: "Crédito" },
      },
      avisos: [],
    });
    const { container } = render(<Pantalla />);
    elegir(container);
    await waitFor(() =>
      expect(screen.getByTestId("campos")).toHaveTextContent("120000|"),
    );
    expect(screen.queryByTestId("linea-del-voucher")).toBeNull();
  });

  it("si no cuadra, el aviso de BelIA y el monto queda para corregir a mano", async () => {
    leer.mockResolvedValue({
      propuesta: {
        monto: null,
        fecha: "2026-12-09",
        medio: "Tarjeta",
        voucher: { propina: 0, total: 55000, tarjeta: null },
      },
      avisos: [
        "El voucher cobra $55.000 y no pude separar la propina: escribe a mano la cuota, sin la propina.",
      ],
    });
    const { container } = render(<Pantalla />);
    elegir(container);
    await waitFor(() =>
      expect(
        screen.getByText(/no pude separar la propina/),
      ).toBeInTheDocument(),
    );
    expect(screen.getByTestId("campos")).toHaveTextContent(
      "0|2026-12-09|Tarjeta",
    );
  });

  it("al cambiar de archivo, el monto del anterior no queda", async () => {
    leer.mockResolvedValueOnce({
      propuesta: { monto: 50000, fecha: "2026-12-09", medio: "Tarjeta" },
      avisos: [],
    });
    const { container } = render(<Pantalla />);
    elegir(container);
    await waitFor(() =>
      expect(screen.getByTestId("campos")).toHaveTextContent("50000|"),
    );
    leer.mockResolvedValueOnce({
      propuesta: { monto: null, fecha: "2026-12-10", medio: "Tarjeta" },
      avisos: ["no pude separar la propina"],
    });
    elegir(container);
    await waitFor(() =>
      expect(screen.getByTestId("campos")).toHaveTextContent(
        "0|2026-12-10|Tarjeta",
      ),
    );
    expect(screen.getByTestId("campos")).not.toHaveTextContent("50000");
  });

  it("una transferencia no muestra línea de voucher", async () => {
    leer.mockResolvedValue({
      propuesta: { monto: 1000, fecha: "2026-12-01", medio: "Transferencia" },
      avisos: [],
    });
    const { container } = render(<Pantalla />);
    elegir(container);
    await waitFor(() =>
      expect(screen.getByTestId("campos")).toHaveTextContent("1000|"),
    );
    expect(screen.queryByTestId("linea-del-voucher")).toBeNull();
  });
});
