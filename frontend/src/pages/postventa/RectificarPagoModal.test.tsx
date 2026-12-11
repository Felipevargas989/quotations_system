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
// igual se guarda; el error del motor (el tope) se lee en español.

vi.mock("../../services/paymentTransactions.service", () => ({
  updatePaymentTransaction: vi.fn(),
}));
vi.mock("../../services/storage.service", () => ({
  uploadPaymentReceipt: vi.fn(),
}));
const guardar = vi.mocked(registros.updatePaymentTransaction);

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
  it("con el monto igual guarda y no manda nada de lo que sobra", async () => {
    guardar.mockResolvedValue({ data: { ok: true } });
    const onSaved = abrir();
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(guardar.mock.calls[0][1]).not.toHaveProperty("sobrante");
  });

  it("el 400 del motor se lee con sus palabras, no «Request failed…»", async () => {
    guardar.mockRejectedValue({
      message: "Request failed with status code 400",
      response: {
        data: {
          message:
            "El monto supera lo que falta pagar del evento: este pago puede quedar en $925.700 como máximo.",
        },
      },
    });
    abrir();
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
    expect(
      await screen.findByText(/este pago puede quedar en \$925\.700/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Request failed/)).not.toBeInTheDocument();
  });
});
