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
import { toast } from "../../components/toast/Toast";
import * as pagos from "../../services/payments.service";
import OrdenarPagos from "./OrdenarPagos";

// LA VARITA «ORDENAR PAGOS» (doc 14 §Ordenar pagos, 10-12-2026).

vi.mock("../../services/payments.service", () => ({
  proponerOrden: vi.fn(),
  aplicarOrden: vi.fn(),
}));
vi.mock("../../components/toast/Toast", () => ({
  toast: { success: vi.fn(), error: vi.fn(), warn: vi.fn() },
}));
const s = vi.mocked(pagos);

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const propuesta = (
  extra: Partial<pagos.PropuestaDeOrden> = {},
): pagos.PropuestaDeOrden => ({
  puede: true,
  yaOrdenado: false,
  huella: "a".repeat(32),
  total: 2526700,
  pagos: [
    {
      numero: 1,
      medio: "Transferencia",
      monto: 1376000,
      fecha: "2026-12-01",
      comprobante: "calza",
    },
    {
      numero: 2,
      medio: "Transferencia",
      monto: 1028000,
      fecha: "2026-12-01",
      comprobante: "no_calza",
    },
  ],
  saldos: [
    {
      payment_number: 3,
      amount: 122700,
      due_date: "2026-12-20",
      payment_type: "Saldo final",
      status: "pendiente",
    },
  ],
  avisos: ["Pago 2: el comprobante dice $1.082.000 y está cargado $1.028.000."],
  ...extra,
});

const abrir = (onOrdenado = vi.fn()) => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <OrdenarPagos quotationId="q1" onOrdenado={onOrdenado} />
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByText("Ordenar pagos"));
  return onOrdenado;
};

describe("OrdenarPagos", () => {
  it("muestra los pagos, el saldo, el total y los avisos", async () => {
    s.proponerOrden.mockResolvedValue(propuesta());
    abrir();
    expect(await screen.findByText("Pago 1 · Transferencia")).toBeVisible();
    expect(screen.getByText("$1.376.000")).toBeVisible();
    expect(screen.getByText("$1.028.000")).toBeVisible();
    expect(screen.getByText("Saldo final")).toBeVisible();
    expect(screen.getByText("$122.700")).toBeVisible();
    expect(screen.getByText("$2.526.700")).toBeVisible();
    expect(screen.getByText("calza")).toBeVisible();
    expect(screen.getByText("no calza")).toBeVisible();
    expect(screen.getByText(/está cargado \$1\.028\.000/)).toBeVisible();
    expect(screen.getByText("Sí, ordenar")).toBeVisible();
    expect(screen.getByText("Dejar como está")).toBeVisible();
  });

  it("ya ordenado: lo dice y no ofrece aplicar", async () => {
    s.proponerOrden.mockResolvedValue(propuesta({ yaOrdenado: true }));
    abrir();
    expect(
      await screen.findByText("Los pagos ya están ordenados."),
    ).toBeVisible();
    expect(screen.queryByText("Sí, ordenar")).toBeNull();
  });

  it("«Sí, ordenar» manda la huella y avisa a la pantalla", async () => {
    s.proponerOrden.mockResolvedValue(propuesta());
    s.aplicarOrden.mockResolvedValue({
      ordenado: true,
      yaOrdenado: false,
      cuotas: 3,
    });
    const onOrdenado = abrir();
    fireEvent.click(await screen.findByText("Sí, ordenar"));
    await waitFor(() => expect(onOrdenado).toHaveBeenCalled());
    expect(s.aplicarOrden).toHaveBeenCalledWith("q1", "a".repeat(32), null);
  });

  // El 353 (caso del 10-12-2026): los comprobantes suman $37.350 más que el
  // evento. La varita muestra lo leído, deja las cuotas en el total y
  // pregunta qué se hace con lo que sobra.
  const propuesta353 = () =>
    propuesta({
      total: 1814100,
      pagos: [
        {
          numero: 1,
          medio: "Transferencia",
          monto: 300000,
          fecha: "2026-01-28",
          comprobante: "calza",
        },
        {
          numero: 2,
          medio: "Transferencia",
          monto: 625750,
          fecha: "2026-01-30",
          comprobante: "calza",
        },
        {
          numero: 3,
          medio: "Transferencia",
          monto: 888350,
          fecha: "2026-02-20",
          comprobante: "calza",
          transferencia: 925700,
          cargado: 888350,
        },
      ],
      saldos: [],
      avisos: [],
      sobra: {
        transferido: 1851450,
        cuesta: 1814100,
        sobra: 37350,
        yaReembolsado: 0,
        yaAdicional: 0,
        porDecidir: 37350,
      },
    });

  it("caso 353: muestra lo que sobra y, por defecto, manda el reembolso pendiente", async () => {
    s.proponerOrden.mockResolvedValue(propuesta353());
    s.aplicarOrden.mockResolvedValue({
      ordenado: true,
      yaOrdenado: false,
      cuotas: 3,
    });
    const onOrdenado = abrir();
    expect(await screen.findByText("Total transferido")).toBeVisible();
    // La fila del pago ya no lleva líneas chicas (Felipe, 11-12-2026): lo
    // cargado queda solo en «Lo que dicen los comprobantes».
    expect(screen.queryByText(/de una transferencia de/)).toBeNull();
    expect(screen.queryByText(/^cargado /)).toBeNull();
    expect(screen.getByText(/\(cargada \$888\.350\)/)).toBeVisible();
    expect(
      screen.getByText(/Sobran \$37\.350: ¿se devuelven al cliente/),
    ).toBeVisible();
    fireEvent.click(screen.getByText("Sí, ordenar"));
    await waitFor(() => expect(onOrdenado).toHaveBeenCalled());
    expect(s.aplicarOrden).toHaveBeenCalledWith("q1", "a".repeat(32), {
      monto: 37350,
      destino: "reembolso",
    });
  });

  it("caso 353: «Se cobró un adicional» lo manda sin reembolso", async () => {
    s.proponerOrden.mockResolvedValue(propuesta353());
    s.aplicarOrden.mockResolvedValue({
      ordenado: true,
      yaOrdenado: false,
      cuotas: 3,
    });
    abrir();
    fireEvent.click(await screen.findByText("Se cobró un adicional"));
    fireEvent.click(screen.getByText("Sí, ordenar"));
    await waitFor(() =>
      expect(s.aplicarOrden).toHaveBeenCalledWith("q1", "a".repeat(32), {
        monto: 37350,
        destino: "adicional",
      }),
    );
  });

  it("falta un comprobante: lista lo pendiente y no ofrece ordenar", async () => {
    s.proponerOrden.mockResolvedValue(
      propuesta({
        puede: false,
        motivo:
          "Para ordenar, cada pago que no es en efectivo necesita su comprobante. Carga los que faltan:",
        pagos: [],
        saldos: [],
        avisos: [],
        pendientes: [
          "Transferencia de $37.500 del 14-12-2025: no tiene comprobante. Cárgalo con «Rectificar» en ese pago.",
        ],
      }),
    );
    abrir();
    expect(await screen.findByText(/necesita su comprobante/)).toBeVisible();
    expect(screen.getByText(/\$37\.500 del 14-12-2025/)).toBeVisible();
    expect(screen.queryByText("Sí, ordenar")).toBeNull();
    expect(screen.getByText("Cerrar")).toBeVisible();
  });

  it("409: avisa y vuelve a proponer", async () => {
    s.proponerOrden.mockResolvedValue(propuesta());
    s.aplicarOrden.mockRejectedValue({ response: { status: 409 } });
    const onOrdenado = abrir();
    fireEvent.click(await screen.findByText("Sí, ordenar"));
    await waitFor(() => expect(toast.warn).toHaveBeenCalled());
    await waitFor(() => expect(s.proponerOrden).toHaveBeenCalledTimes(2));
    expect(onOrdenado).not.toHaveBeenCalled();
  });
});
