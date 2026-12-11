// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as pagos from "../../services/payments.service";
import * as registros from "../../services/paymentTransactions.service";
import type { EventRow } from "./filasDePostVenta";
import RegistrarPagoPanel from "./RegistrarPagoPanel";

// PAGARON DE MÁS AL REGISTRAR UN PAGO (doc 14, caso 353, sprint 2;
// Felipe, 11-12-2026): BelIA lee un comprobante de $925.700 cuando el saldo
// es $888.350 y el formulario pregunta qué se hace con lo que sobra.

vi.mock("../../services/payments.service", () => ({
  leerComprobante: vi.fn(),
}));
vi.mock("../../services/paymentTransactions.service", () => ({
  createOverflowPayment: vi.fn(),
  sobranteDelRegistro: vi.fn(),
}));
vi.mock("../../services/storage.service", () => ({
  uploadPaymentReceipt: vi.fn().mockResolvedValue({
    success: true,
    url: "c1/payment-receipts/q353/c.jpeg",
  }),
}));
vi.mock("../../components/toast/Toast", () => ({
  toast: { success: vi.fn(), error: vi.fn(), warn: vi.fn() },
}));
const leer = vi.mocked(pagos.leerComprobante);
const registrar = vi.mocked(registros.createOverflowPayment);
const cuantoSobra = vi.mocked(registros.sobranteDelRegistro);

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const evento = (pagado2: number, cancelled = false) =>
  ({
    quotationId: "q353",
    cancelled,
    payments: [
      { id: "k1", payment_number: 1, amount: 925750, paid_amount: 925750 },
      { id: "k2", payment_number: 2, amount: 888350, paid_amount: pagado2 },
    ],
  }) as unknown as EventRow;

const sobra = {
  transferido: 1851450,
  cuesta: 1814100,
  sobra: 37350,
  yaReembolsado: 0,
  yaAdicional: 0,
  porDecidir: 37350,
};

async function abrirConComprobante(pagado2 = 0) {
  leer.mockResolvedValue({
    propuesta: { monto: 925700, fecha: "2026-02-20", medio: "Transferencia" },
    avisos: [],
  });
  cuantoSobra.mockResolvedValue(sobra);
  registrar.mockResolvedValue({
    data: {
      total: 925700,
      distribution: [],
      sobrante: "nace un reembolso de $37.350 por devolver al cliente",
    } as never,
  });
  const onChanged = vi.fn();
  const { container } = render(
    <RegistrarPagoPanel event={evento(pagado2)} onChanged={onChanged} />,
  );
  fireEvent.click(screen.getByText("+ Registrar pago"));
  const input = container.querySelector(
    'input[type="file"]',
  ) as HTMLInputElement;
  fireEvent.change(input, {
    target: { files: [new File(["x"], "c.jpeg", { type: "image/jpeg" })] },
  });
  await screen.findByText(/Este pago pasa el saldo: se anota \$925\.700/);
  return onChanged;
}

describe("Registrar un pago que pasa el saldo (caso 353)", () => {
  it("BelIA lee de más: pregunta y, por defecto, manda el reembolso pendiente", async () => {
    const onChanged = await abrirConComprobante();
    expect(cuantoSobra).toHaveBeenCalledWith("q353", 925700);
    expect(
      screen.getByText(/Sobran \$37\.350: ¿se devuelven al cliente/),
    ).toBeVisible();
    fireEvent.click(screen.getByText("Registrar $925.700"));
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    expect(registrar).toHaveBeenCalledWith(
      expect.objectContaining({
        amount: 925700,
        sobrante: { monto: 37350, destino: "reembolso" },
      }),
    );
  });

  it("«Se cobró un adicional» lo manda sin reembolso", async () => {
    const onChanged = await abrirConComprobante();
    fireEvent.click(screen.getByText("Se cobró un adicional"));
    fireEvent.click(screen.getByText("Registrar $925.700"));
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    expect(registrar).toHaveBeenCalledWith(
      expect.objectContaining({
        sobrante: { monto: 37350, destino: "adicional" },
      }),
    );
  });

  it("con el evento ya pagado el botón sigue y avisa que pasa del total", async () => {
    render(<RegistrarPagoPanel event={evento(888350)} onChanged={vi.fn()} />);
    fireEvent.click(screen.getByText("+ Registrar pago"));
    expect(
      screen.getByText(
        "El evento ya está pagado: lo que registres pasa del total.",
      ),
    ).toBeVisible();
  });

  it("un evento anulado sin saldo no ofrece registrar pagos", () => {
    render(
      <RegistrarPagoPanel event={evento(888350, true)} onChanged={vi.fn()} />,
    );
    expect(screen.queryByText("+ Registrar pago")).toBeNull();
  });
});
