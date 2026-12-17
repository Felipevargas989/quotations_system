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
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as api from "../../services/cobros.service";
import type { CobroDeCabana } from "../../services/cobros.service";
import AvisoDeCobros from "./AvisoDeCobros";
import CobrosDeCabanas from "./CobrosDeCabanas";

// LOS COBROS DE CABAÑAS (doc 26 §7; Felipe, 16-12-2026): un botón por
// cabaña, «Registrar pago», que abre la ventana; según de dónde viene la
// reserva se cobra aquí o no.

vi.mock("../../services/cobros.service", () => ({
  getCobros: vi.fn(),
  registrarPago: vi.fn(() => Promise.resolve({})),
  marcarSinCobro: vi.fn(() => Promise.resolve({})),
  volverAPendiente: vi.fn(() => Promise.resolve({})),
  quitarPago: vi.fn(() => Promise.resolve({})),
  ponerQuienCobra: vi.fn(() => Promise.resolve([])),
  getConexionConAloha: vi.fn(() =>
    Promise.resolve({
      disponible: true,
      conectado: false,
      por: null,
      desde: null,
      error: null,
    }),
  ),
  conectarConAloha: vi.fn(),
}));
vi.mock("./cabanas", () => ({ LLAVE_CABANAS: ["cabanas"] }));
vi.mock("../../services/aloha.service", () => ({ boletearReserva: vi.fn() }));
vi.mock("../../services/facturas.service", () => ({
  buscarRazonSocial: vi.fn(),
}));
vi.mock("../../components/toast/Toast", () => ({
  toast: { error: vi.fn(), success: vi.fn(), warn: vi.fn() },
}));

const m = vi.mocked(api);
const cobro = (c: Partial<CobroDeCabana> = {}): CobroDeCabana => ({
  reserva_id: "r1",
  codigo: "VDSQ-001030",
  cabana: "Cabaña para 4 Personas",
  numero: "7",
  huesped: "Ana Soto",
  llegada: "2026-12-20",
  salida: "2026-12-21",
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
const LISTA: ReactNode = <CobrosDeCabanas puedeConfigurar />;
const pintar = (
  reservas: CobroDeCabana[],
  { caja = true, que = LISTA }: { caja?: boolean; que?: ReactNode } = {},
) => {
  m.getCobros.mockResolvedValue({
    usa_aloha: true,
    caja_abierta: caja,
    canales: [
      { canal: "direct", nombre: "Directa", quien: "recepcion" },
      { canal: "airbnb", nombre: "Airbnb", quien: "canal" },
      { canal: "booking_com", nombre: "Booking", quien: null },
    ],
    reservas,
  });
  return render(
    <QueryClientProvider client={new QueryClient()}>{que}</QueryClientProvider>,
  );
};
const abrir = async (nombre = "Registrar pago") => {
  fireEvent.click(await screen.findByRole("button", { name: nombre }));
  return screen.findByRole("dialog");
};
const pagoCon = (medio: string) => {
  fireEvent.click(screen.getByRole("button", { name: "Elige cómo pagó" }));
  fireEvent.click(screen.getByRole("button", { name: medio }));
};
const enLaVentana = (nombre: string) =>
  within(screen.getByRole("dialog")).getByRole("button", { name: nombre });

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("Cobros de cabañas", () => {
  it("registra lo que falta con el medio elegido", async () => {
    pintar([cobro()]);
    await abrir();
    expect(enLaVentana("Registrar pago")).toBeDisabled();
    pagoCon("Débito");
    fireEvent.click(enLaVentana("Registrar pago"));
    await waitFor(() =>
      expect(m.registrarPago).toHaveBeenCalledWith(
        "r1",
        expect.objectContaining({
          canal: "direct",
          monto: 130000,
          medio: "debito",
          llave: expect.any(String),
        }),
      ),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("con la caja cerrada no deja registrar y dice por qué", async () => {
    pintar([cobro()], { caja: false });
    await abrir();
    pagoCon("Efectivo");
    expect(enLaVentana("Registrar pago")).toBeDisabled();
    expect(screen.getByText(/La caja está cerrada/)).toBeInTheDocument();
  });

  it("la que cobra Airbnb: nada que cobrar, solo confirmar", async () => {
    pintar([
      cobro({
        canal: "airbnb",
        canal_nombre: "Airbnb",
        quien: "canal",
        estado: "canal",
      }),
    ]);
    await abrir("Cobra Airbnb");
    expect(
      screen.getByText("Airbnb ya cobró el alojamiento."),
    ).toBeInTheDocument();
    expect(screen.queryByText("Pagó con")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Confirmar" }));
    await waitFor(() =>
      expect(m.marcarSinCobro).toHaveBeenCalledWith("r1", "airbnb"),
    );
  });

  it("Airbnb con saldo: se cobran los extras", async () => {
    pintar([
      cobro({
        canal: "airbnb",
        canal_nombre: "Airbnb",
        quien: "canal",
        total: 174738,
        pagado_antes: 144738,
        falta: 30000,
      }),
    ]);
    await abrir();
    expect(screen.getByText(/solo los extras/)).toBeInTheDocument();
    pagoCon("Débito");
    fireEvent.click(enLaVentana("Registrar pago"));
    await waitFor(() =>
      expect(m.registrarPago).toHaveBeenCalledWith(
        "r1",
        expect.objectContaining({
          canal: "airbnb",
          monto: 30000,
          extra: true,
        }),
      ),
    );
  });

  it("pagada: dice cuánto entró de verdad a la caja", async () => {
    pintar([
      cobro({
        estado: "pagada",
        total: 174738,
        pagado_antes: 144738,
        registrado: 30000,
        falta: 0,
      }),
    ]);
    expect(await screen.findByText("$30.000 en la caja")).toBeInTheDocument();
  });

  it("sin saldo a la vista, «Cobrar un extra» pide el monto en blanco", async () => {
    pintar([
      cobro({
        canal: "airbnb",
        canal_nombre: "Airbnb",
        quien: "canal",
        estado: "canal",
      }),
    ]);
    await abrir("Cobra Airbnb");
    fireEvent.click(screen.getByRole("button", { name: /Cobrar un extra/ }));
    pagoCon("Efectivo");
    expect(enLaVentana("Registrar pago")).toBeDisabled();
  });

  it("la pagada muestra su pago y se puede quitar", async () => {
    pintar([
      cobro({
        estado: "pagada",
        falta: 0,
        registrado: 130000,
        pagos: [
          {
            id: 9,
            monto: 130000,
            medio: "debito",
            registrado_en: "2026-12-20T18:00:00Z",
            registrado_por_nombre: "Rosa",
          },
        ],
      }),
    ]);
    await abrir("Pagada");
    fireEvent.click(screen.getByRole("button", { name: "Quitar" }));
    fireEvent.click(screen.getByRole("button", { name: "Sí, quitar" }));
    await waitFor(() => expect(m.quitarPago).toHaveBeenCalledWith(9));
  });

  it("quien revisa dice quién cobra cada canal", async () => {
    pintar([]);
    fireEvent.click(await screen.findByText("Quién cobra cada canal"));
    expect(await screen.findByText("Aloha sin conectar")).toBeInTheDocument();
    const booking = screen.getByRole("group", { name: "Quién cobra Booking" });
    fireEvent.click(booking.querySelector("button") as HTMLElement);
    await waitFor(() =>
      expect(m.ponerQuienCobra).toHaveBeenCalledWith(
        "booking_com",
        "recepcion",
      ),
    );
  });

  it("antes de cerrar la caja avisa cuáles faltan, sin montos", async () => {
    pintar([cobro(), cobro({ reserva_id: "r2", numero: "3", llego: false })], {
      que: <AvisoDeCobros />,
    });
    const aviso = await screen.findByText(/Sin cobro registrado/);
    expect(aviso).toHaveTextContent("Cabaña 7");
    expect(aviso).not.toHaveTextContent(/Cabaña 3|\$/);
  });
});
