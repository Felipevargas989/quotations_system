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
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { LateCheckout as Late } from "../../services/conversaciones.service";
import LateCheckout from "./LateCheckout";

const decidirLate = vi.fn();
vi.mock("../../services/conversaciones.service", () => ({
  decidirLate: (...a: unknown[]) => decidirLate(...a) as unknown,
  simularPago: vi.fn(),
}));

const pintar = (late: Partial<Late> = {}, mandado = false, puede = true) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <LateCheckout
        chat={7}
        reserva={{ salida: "2027-01-07", simulada: false, se_puede: true }}
        late={{
          id: 5,
          estado: "pedido",
          monto: 39000,
          cargo_en: null,
          link_pago: null,
          resuelto_por_nombre: null,
          ...late,
        }}
        mandado={mandado}
        puede={puede}
        onCambio={vi.fn()}
      />
    </QueryClientProvider>,
  );

beforeEach(() => {
  vi.clearAllMocks();
  decidirLate.mockResolvedValue({ ok: true });
});
afterEach(cleanup);

it("no cobra sin confirmar que la cabaña está libre", async () => {
  pintar();
  fireEvent.click(screen.getByText("Se puede: mandar link"));
  expect(decidirLate).not.toHaveBeenCalled();
  expect(screen.getByText(/no se entrega a otra persona/)).toBeVisible();
  fireEvent.click(screen.getByText("Sí, mandar"));
  await waitFor(() =>
    expect(decidirLate).toHaveBeenCalledWith(7, 5, "aceptar"),
  );
});

it("«No se puede» le avisa al cliente", async () => {
  pintar();
  fireEvent.click(screen.getByText("No se puede"));
  fireEvent.click(screen.getByText("Sí, avisar"));
  await waitFor(() =>
    expect(decidirLate).toHaveBeenCalledWith(7, 5, "rechazar"),
  );
});

it("con el link enviado, solo queda anular", () => {
  pintar({ estado: "por_pagar", link_pago: "https://x" }, true);
  expect(screen.queryByText("Mandar link de pago")).toBeNull();
  expect(screen.getByText("Anular")).toBeEnabled();
});

it("sin el permiso no se decide", () => {
  pintar({}, false, false);
  expect(screen.getByText("Se puede: mandar link")).toBeDisabled();
});
