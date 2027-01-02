// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { CuentaDelCliente as Cuenta } from "../../services/cuentaDelCliente.service";
import CuentaDelCliente from "./CuentaDelCliente";

const leer = vi.hoisted(() => vi.fn());
vi.mock("../../services/cuentaDelCliente.service", () => ({
  getCuentaDelCliente: leer,
}));
afterEach(cleanup);

const evento = { id: "e1", numero: 481, tipo: "Paseo", fecha: "2026-12-26" };
const factura = (folio: number, total: number) => ({
  id: folio,
  tipo: 33,
  folio,
  fecha: "2026-12-11",
  razon_social: "Empresa de prueba",
  total,
  evento,
});
const cuenta = (mas: Partial<Cuenta> = {}): Cuenta => ({
  debe: 0,
  con_factura: 0,
  sin_factura: 0,
  pendientes: [],
  pagadas: [],
  anuladas: [],
  sin_evento: [],
  con_facturacion: true,
  ...mas,
});
const ver = (datos: Cuenta | null) => {
  leer.mockResolvedValue(datos);
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <CuentaDelCliente clientId="c1" />
      </MemoryRouter>
    </QueryClientProvider>,
  );
};

describe("CuentaDelCliente (doc 19 §9.97)", () => {
  it("lo que debe, con y sin factura, y lo pagado plegado", async () => {
    ver(
      cuenta({
        debe: 1500,
        con_factura: 1000,
        sin_factura: 500,
        pendientes: [
          {
            ...factura(417, 1200),
            clase: "documento",
            debe: 1000,
            vence: "2000-01-10",
          },
          { clase: "sin_factura", debe: 500, vence: "2999-01-10", evento },
        ],
        pagadas: [factura(386, 300)],
      }),
    );
    expect(await screen.findByText("Debe $1.500")).toBeTruthy();
    expect(screen.getByText("Factura 417")).toBeTruthy();
    expect(screen.getByText("venció el 10/01/2000")).toBeTruthy();
    expect(screen.getByText("vence el 10/01/2999")).toBeTruthy();
    expect(screen.getByText("abonada en parte, total $1.200")).toBeTruthy();
    expect(screen.getAllByText("N° 481")[0].getAttribute("href")).toBe(
      "/negocio/e1",
    );
    expect(screen.queryByText("Factura 386")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Pagadas/ }));
    expect(screen.getByText("Factura 386")).toBeTruthy();
  });

  it("sin deuda lo dice, y muestra seis pendientes de una vez", async () => {
    ver(cuenta());
    expect(await screen.findByText("Sin deuda")).toBeTruthy();
    cleanup();
    ver(
      cuenta({
        debe: 8,
        sin_factura: 8,
        pendientes: Array.from({ length: 8 }, (_, i) => ({
          clase: "sin_factura" as const,
          debe: 1,
          vence: null,
          evento: { ...evento, id: `e${i}`, numero: i },
        })),
      }),
    );
    fireEvent.click(await screen.findByText("Ver 2 más"));
    expect(screen.getByText("N° 7")).toBeTruthy();
  });

  it("quien no ve los montos no ve la tarjeta", async () => {
    const { container } = ver(null);
    await vi.waitFor(() => expect(container.textContent).toBe(""));
  });

  it("sin facturación electrónica no habla de facturas", async () => {
    ver(
      cuenta({
        debe: 500,
        sin_factura: 500,
        con_facturacion: false,
        pendientes: [{ clase: "sin_factura", debe: 500, vence: null, evento }],
      }),
    );
    expect(await screen.findByText("Por cobrar")).toBeTruthy();
    expect(screen.queryByText("Sin factura")).toBeNull();
  });
});
