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

function Pantalla({ saldo = 2000000 }: { readonly saldo?: number }) {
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
        leerComprobante={{ quotationId: "q1", saldo }}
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
