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
import * as registros from "../../services/paymentTransactions.service";
import RectificarPagoModal from "./RectificarPagoModal";

// RECTIFICAR UN PAGO (falla del 496, Felipe, 11-12-2026): con el monto
// igual se guarda sin preguntar; si sube y pasa el saldo, la misma pregunta
// de «Registrar pago»; el error del motor se lee en español.

vi.mock("../../services/paymentTransactions.service", () => ({
  updatePaymentTransaction: vi.fn(),
  sobranteDelRegistro: vi.fn(),
}));
vi.mock("../../services/storage.service", () => ({
  uploadPaymentReceipt: vi.fn(),
}));
const guardar = vi.mocked(registros.updatePaymentTransaction);
const cuantoSobra = vi.mocked(registros.sobranteDelRegistro);

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const tx = {
  id: 406,
  payment_id: "k2",
  quotation_id: "q496",
  amount: 925700,
  transaction_date: "2026-12-10",
  payment_method: "Transferencia",
  notes: null,
  receipt_photo_url: null,
} as unknown as registros.PaymentTransaction;

const abrir = (onSaved = vi.fn()) => {
  render(
    <RectificarPagoModal
      tx={tx}
      quotationId="q496"
      onClose={vi.fn()}
      onSaved={onSaved}
    />,
  );
  return onSaved;
};

describe("Rectificar pago (caso 496)", () => {
  it("con el monto igual guarda sin preguntar ni pedir lo que sobra", async () => {
    guardar.mockResolvedValue({ data: { ok: true } });
    const onSaved = abrir();
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(cuantoSobra).not.toHaveBeenCalled();
    expect(guardar.mock.calls[0][1]).not.toHaveProperty("sobrante");
  });

  it("el 400 del motor se lee con sus palabras, no «Request failed…»", async () => {
    guardar.mockRejectedValue({
      message: "Request failed with status code 400",
      response: { data: { message: "El pago no se puede rectificar." } },
    });
    abrir();
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
    expect(
      await screen.findByText("El pago no se puede rectificar."),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Request failed/)).not.toBeInTheDocument();
  });

  it("si sube y pasa el saldo, pregunta y manda la decisión", async () => {
    cuantoSobra.mockResolvedValue({
      transferido: 1911450,
      cuesta: 1814100,
      sobra: 97350,
      yaReembolsado: 37350,
      yaAdicional: 50000,
      porDecidir: 10000,
    });
    guardar.mockResolvedValue({ data: { ok: true } });
    const onSaved = abrir();
    const monto = screen.getAllByRole("textbox")[0];
    fireEvent.change(monto, { target: { value: "935.700" } });
    fireEvent.blur(monto);
    await screen.findByText(/Sobran \$10\.000/);
    expect(cuantoSobra).toHaveBeenCalledWith("q496", 10000);
    fireEvent.click(screen.getByText("Se cobró un adicional"));
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(guardar.mock.calls[0][1]).toMatchObject({
      amount: 935700,
      sobrante: { monto: 10000, destino: "adicional" },
    });
  });
});
