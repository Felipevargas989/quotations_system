// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as aloha from "../../services/aloha.service";
import type { ReservaPorBoletear } from "../../services/aloha.service";
import * as cobros from "../../services/cobros.service";
import type { CobroDeCabana } from "../../services/cobros.service";
import AvisoDeCobros from "./AvisoDeCobros";
import CabanasDeRecepcion from "./CabanasDeRecepcion";

// «CABAÑAS» DE RECEPCIÓN EN TRES BLOQUES (doc 26 §7.1; Felipe, 16-12-2026).

vi.mock("../../services/cobros.service", () => ({
  getCobros: vi.fn(),
  registrarPago: vi.fn(() => Promise.resolve({})),
}));
vi.mock("../../services/aloha.service", () => ({
  getPorBoletearAloha: vi.fn(),
  getContactoDeReserva: vi.fn(() => Promise.resolve({ telefono: null })),
}));
vi.mock("../../services/facturas.service", () => ({
  buscarRazonSocial: vi.fn(() => Promise.resolve(null)),
}));
vi.mock("../../components/toast/Toast", () => ({
  toast: { error: vi.fn(), success: vi.fn(), warn: vi.fn() },
}));

const HOY = "2026-12-16";
const cobro = (c: Partial<CobroDeCabana> = {}): CobroDeCabana => ({
  reserva_id: "r1",
  codigo: "VDSQ-001030",
  cabana: "Cabaña para 4 Personas",
  numero: "7",
  huesped: "Ana Soto",
  llegada: HOY,
  salida: "2026-12-18",
  llego: true,
  canal: "direct",
  canal_nombre: "Directa",
  quien: "recepcion",
  total: 130000,
  moneda: "CLP",
  pagado_antes: 0,
  registrado: 0,
  falta: 130000,
  estado: "pendiente",
  pagos: [],
  ...c,
});
const porPedir = (r: Partial<ReservaPorBoletear> = {}): ReservaPorBoletear => ({
  reserva_id: "p1",
  codigo: "VDSQ-000992",
  cabana: "Cabaña para 2 Personas",
  numero: "4",
  huesped: "Luis Rojas",
  correo: null,
  canal_nombre: "Airbnb",
  llegada: HOY,
  salida: "2026-12-18",
  noches: 2,
  estado: "checked_in",
  total: 174738,
  pagado: 174738,
  saldo: 0,
  boleteado: 0,
  por_boletear: 174738,
  en_camino: false,
  motivo: "check_in",
  atrasada: false,
  revisar: false,
  ...r,
});
const pintar = ({
  reservas = [],
  proximas = [],
  pendientes = [],
  aviso = false,
}: {
  reservas?: CobroDeCabana[];
  proximas?: CobroDeCabana[];
  pendientes?: ReservaPorBoletear[];
  aviso?: boolean;
}) => {
  vi.mocked(cobros.getCobros).mockResolvedValue({
    usa_aloha: true,
    caja_abierta: true,
    hoy: HOY,
    canales: [{ canal: "direct", nombre: "Directa", quien: "recepcion" }],
    reservas,
    proximas,
  });
  vi.mocked(aloha.getPorBoletearAloha).mockResolvedValue({
    conectado: true,
    reservas: pendientes,
  });
  return render(
    <QueryClientProvider client={new QueryClient()}>
      {aviso ? <AvisoDeCobros /> : <CabanasDeRecepcion />}
    </QueryClientProvider>,
  );
};
const bloque = (nombre: RegExp) =>
  screen.findByRole("region", { name: nombre });

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("Cabañas de recepción", () => {
  it("los tres bloques, en orden, con su cuenta", async () => {
    pintar({
      reservas: [cobro()],
      pendientes: [porPedir()],
      proximas: [cobro({ reserva_id: "x", llegada: "2026-12-20" })],
    });
    await screen.findByText("1 por solicitar");
    await screen.findByText("1 cabaña en 14 días");
    expect(
      screen.getAllByRole("region").map((r) => r.getAttribute("aria-label")),
    ).toEqual([
      "Check-in hoy · miércoles 16",
      "Pendientes de boleta o factura",
      "Próximos check-in",
    ]);
  });

  it("check-in hoy: lo que falta, lo ya pagado y «Registrar pago»", async () => {
    pintar({
      reservas: [
        cobro({
          canal_nombre: "Airbnb",
          total: 174738,
          pagado_antes: 144738,
          falta: 30000,
        }),
      ],
    });
    const b = within(await bloque(/^Check-in hoy · /));
    expect(b.getByText("Airbnb")).toBeInTheDocument();
    expect(b.getByText("$30.000")).toBeInTheDocument();
    expect(b.getByText("ya pagó $144.738")).toBeInTheDocument();
    fireEvent.click(b.getByRole("button", { name: "Registrar pago" }));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });

  it("las de otro día sin cobro siguen, después de las de hoy y marcadas", async () => {
    pintar({
      reservas: [
        cobro({ reserva_id: "a", numero: "2", llegada: "2026-12-15" }),
        cobro({ reserva_id: "b", numero: "9" }),
      ],
    });
    const b = within(await bloque(/^Check-in hoy · /));
    expect(b.getByText("1 cabaña · 1 atrasada")).toBeInTheDocument();
    const filas = b.getAllByRole("row").slice(1);
    expect(filas[0]).toHaveTextContent("Cabaña 9");
    expect(filas[1]).toHaveTextContent(/Cabaña 2.*Atrasada/);
  });

  it("resuelta: «Pagada» o «Cobra X»; sin check-in, dice qué falta", async () => {
    pintar({
      reservas: [
        cobro({ estado: "pagada", registrado: 130000, falta: 0, llego: false }),
        cobro({ reserva_id: "c", estado: "canal", canal_nombre: "Airbnb" }),
      ],
    });
    const b = within(await bloque(/^Check-in hoy · /));
    expect(b.getByRole("button", { name: "Pagada" })).toBeInTheDocument();
    expect(b.getByText("en la caja $130.000")).toBeInTheDocument();
    expect(b.getByText("Falta check-in")).toBeInTheDocument();
    expect(b.getByRole("button", { name: "Cobra Airbnb" })).toBeInTheDocument();
    expect(b.queryByRole("button", { name: "Registrar pago" })).toBeNull();
  });

  it("pendientes: «Solicitar» abre boleta o factura; la pedida dice «Solicitada»", async () => {
    pintar({
      pendientes: [
        porPedir(),
        porPedir({
          reserva_id: "p2",
          numero: "8",
          boleteado: 90000,
          por_boletear: 0,
          en_camino: true,
        }),
      ],
    });
    const b = within(await bloque(/^Pendientes/));
    expect(await b.findByText("$174.738")).toBeInTheDocument();
    expect(b.getByText("1 por solicitar")).toBeInTheDocument();
    expect(b.getByText("Solicitada").closest("tr")).toHaveTextContent(
      "$90.000",
    );
    fireEvent.click(b.getByRole("button", { name: "Solicitar" }));
    const dialogo = await screen.findByRole("dialog");
    expect(dialogo).toHaveTextContent(/Boleta/);
    expect(dialogo).toHaveTextContent(/Factura/);
  });

  it("próximos: solo para mirar, sin botones", async () => {
    pintar({
      proximas: [
        cobro({ llegada: "2026-12-20", llego: false, falta: 65000 }),
        cobro({
          reserva_id: "y",
          llegada: "2026-12-21",
          llego: false,
          estado: "ya_pagada",
          falta: 0,
        }),
        cobro({
          reserva_id: "z",
          llegada: "2026-12-22",
          llego: false,
          moneda: "USD",
          total: 289,
          falta: null,
        }),
      ],
    });
    const b = within(await bloque(/^Próximos/));
    await waitFor(() => expect(b.getAllByText("Falta pago")).toHaveLength(2));
    expect(b.getByText("$65.000")).toBeInTheDocument();
    expect(b.getByText("Pagada")).toBeInTheDocument();
    expect(b.getByText("USD 289")).toBeInTheDocument();
    expect(b.queryByRole("button")).toBeNull();
  });

  it("el aviso del cierre no cuenta los próximos check-in", async () => {
    pintar({
      aviso: true,
      reservas: [cobro()],
      proximas: [cobro({ reserva_id: "x", numero: "3" })],
    });
    const aviso = await screen.findByText(/Sin cobro registrado/);
    expect(aviso).toHaveTextContent("Cabaña 7");
    expect(aviso).not.toHaveTextContent("Cabaña 3");
  });
});
