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
vi.mock("../../services/boletas.service", () => ({
  getTarifario: vi.fn(() =>
    Promise.resolve([
      { id: 1, nombre: "Tinaja con tabla", precio: 30000, activo: true },
      { id: 2, nombre: "Vino moscatel", precio: 11000, activo: true },
      { id: 3, nombre: "Cabaña vieja", precio: 5, activo: false },
    ]),
  ),
}));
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
const ELEGIR_EXTRA = "Tinaja, vino, otro…";
const cobrar = async (que: RegExp) => {
  fireEvent.click(
    (await screen.findAllByRole("button", { name: ELEGIR_EXTRA }))[0],
  );
  fireEvent.click(await screen.findByRole("button", { name: que }));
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
    // Sin decir qué fue no se registra (§7.3).
    expect(screen.getByText("En Aloha faltan $30.000.")).toBeInTheDocument();
    expect(enLaVentana("Registrar pago")).toBeDisabled();
    await cobrar(/Tinaja con tabla/);
    expect(screen.queryByText(/En Aloha faltan/)).toBeNull();
    fireEvent.click(enLaVentana("Registrar pago"));
    await waitFor(() =>
      expect(m.registrarPago).toHaveBeenCalledWith(
        "r1",
        expect.objectContaining({
          canal: "airbnb",
          monto: 30000,
          extra: true,
          conceptos: [{ tarifario_id: 1, cantidad: 1 }],
        }),
      ),
    );
  });

  const conSaldo = () =>
    cobro({
      canal: "airbnb",
      canal_nombre: "Airbnb",
      quien: "canal",
      total: 174738,
      pagado_antes: 144738,
      falta: 30000,
    });

  it("§7.3: «Otro» parte con el saldo y pide qué es", async () => {
    pintar([conSaldo()]);
    await abrir();
    pagoCon("Débito");
    await cobrar(/^Otro/);
    expect(enLaVentana("Registrar pago")).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Qué es"), {
      target: { value: "Tour a la viña" },
    });
    fireEvent.click(enLaVentana("Registrar pago"));
    await waitFor(() =>
      expect(m.registrarPago).toHaveBeenCalledWith(
        "r1",
        expect.objectContaining({
          monto: 30000,
          conceptos: [{ nombre: "Tour a la viña", monto: 30000 }],
        }),
      ),
    );
  });

  it("§7.3: varios suman el pago, y avisa si no calza con Aloha", async () => {
    pintar([conSaldo()]);
    await abrir();
    await cobrar(/Vino moscatel/);
    expect(
      screen.getByText("En Aloha faltan $30.000: no calza con lo elegido."),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Agregar otro" }));
    await cobrar(/Tinaja con tabla/);
    // $41.000 pasa de lo que falta.
    expect(screen.getByText(/Es más de lo que falta/)).toBeInTheDocument();
    pagoCon("Débito");
    expect(enLaVentana("Registrar pago")).toBeDisabled();
  });

  it("§7.3: en una directa es opcional y el resto es alojamiento", async () => {
    pintar([cobro()]);
    await abrir();
    pagoCon("Débito");
    fireEvent.click(screen.getByRole("button", { name: /Incluye un extra/ }));
    await cobrar(/Tinaja con tabla/);
    expect(
      screen.getByText("Los otros $100.000 son alojamiento."),
    ).toBeInTheDocument();
    fireEvent.click(enLaVentana("Registrar pago"));
    await waitFor(() =>
      expect(m.registrarPago).toHaveBeenCalledWith(
        "r1",
        expect.objectContaining({
          monto: 130000,
          conceptos: [{ tarifario_id: 1, cantidad: 1 }],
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
            conceptos: [
              {
                nombre: "Vino moscatel",
                cantidad: 2,
                precio: 11000,
                tarifario_id: 2,
              },
            ],
          },
        ],
      }),
    ]);
    await abrir("Pagada");
    expect(screen.getByText("2 × Vino moscatel")).toBeInTheDocument();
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
