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
import * as aloha from "../../services/aloha.service";
import * as caja from "../../services/caja.service";
import * as cobros from "../../services/cobros.service";
import type { CobroDeCabana } from "../../services/cobros.service";
import AprobarElCierre from "./AprobarElCierre";
import CajaDeRecepcion from "./CajaDeRecepcion";
import PagosPorDecidir from "./PagosPorDecidir";
import PantallaDeCabanas from "./PantallaDeCabanas";

// LOS PAGOS DE ALOHA ENTRAN SOLOS (doc 26 §7.5): recepción solo dice débito
// o crédito, y lo que cambia con la caja cerrada lo decide quien revisa.

vi.mock("../../services/cobros.service", () => ({
  getCobros: vi.fn(),
  marcarTarjeta: vi.fn(() => Promise.resolve(null)),
  quitarPago: vi.fn(),
  registrarPago: vi.fn(),
  marcarSinCobro: vi.fn(),
}));
vi.mock("../../services/caja.service", () => ({
  getCaja: vi.fn(),
  abrirCaja: vi.fn(),
  cerrarCaja: vi.fn(),
  anotarIngreso: vi.fn(),
  anotarRetiro: vi.fn(),
  anotarGasto: vi.fn(),
  getEsperadoDeLaCaja: vi.fn(),
  getCierres: vi.fn(),
  getResumenDeCierres: vi.fn(),
  getCierre: vi.fn(),
  decidirPagoDeAloha: vi.fn(),
  revisarCierre: vi.fn(),
}));
vi.mock("../../services/aloha.service", () => ({
  getPorBoletearAloha: vi.fn(() =>
    Promise.resolve({ conectado: true, reservas: [] }),
  ),
  boletearReserva: vi.fn(() => Promise.resolve({ solicitud: {} })),
  getContactoDeReserva: vi.fn(() => Promise.resolve({ telefono: null })),
}));
vi.mock("../../services/solicitudes.service", () => ({
  aprobarSolicitud: vi.fn(),
  rechazarSolicitud: vi.fn(),
}));
vi.mock("../../services/boletas.service", () => ({
  getTarifario: vi.fn(() => Promise.resolve([])),
}));
vi.mock("../../services/facturas.service", () => ({
  buscarRazonSocial: vi.fn(() => Promise.resolve(null)),
}));
vi.mock("../../services/pulseras.service", () => ({ getPulseras: vi.fn() }));
vi.mock("../../components/toast/Toast", () => ({
  toast: { error: vi.fn(), success: vi.fn(), warn: vi.fn() },
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const pintar = (que: ReactNode) =>
  render(
    <QueryClientProvider client={new QueryClient()}>{que}</QueryClientProvider>,
  );

const pagada = (medio: "tarjeta" | "efectivo"): CobroDeCabana => ({
  reserva_id: "r1",
  codigo: "VDSQ-001046",
  cabana: "Cabaña para 8 Personas",
  numero: "14",
  huesped: "Luis Pérez",
  correo: "luis@example.com",
  llegada: "2026-12-28",
  salida: "2026-12-29",
  llego: true,
  canal: "direct",
  canal_nombre: "Directa",
  quien: "recepcion",
  total: 222000,
  moneda: "CLP",
  pagado_antes: 0,
  registrado: 222000,
  falta: 0,
  estado: "pagada",
  pagos: [
    {
      id: 9,
      monto: 222000,
      medio,
      registrado_en: "2026-12-28T18:42:00Z",
      registrado_por_nombre: null,
      origen: "aloha",
      entrada: "en_caja",
    },
  ],
  documento: {
    tipo: null,
    por_pedir: 222000,
    pide_monto: false,
    en_camino: false,
    pagado: 222000,
    boleteado: 0,
  },
});
const conCobros = (reservas: CobroDeCabana[], sin_leer = 0) =>
  vi.mocked(cobros.getCobros).mockResolvedValue({
    usa_aloha: true,
    caja_abierta: true,
    hoy: "2026-12-28",
    canales: [{ canal: "direct", nombre: "Directa", quien: "recepcion" }],
    reservas,
    proximas: [],
    automatica: true,
    sin_leer,
  });

describe("la cabaña que ya se pagó en Aloha", () => {
  const abrirVentana = async () => {
    fireEvent.click(
      await screen.findByRole("button", { name: /solicitar|registrar/i }),
    );
    return within(await screen.findByRole("dialog"));
  };

  it("con tarjeta: no se quita aquí, y solo pregunta débito o crédito", async () => {
    conCobros([pagada("tarjeta")]);
    pintar(<PantallaDeCabanas solicita />);
    const v = await abrirVentana();
    expect(v.getByText(/Entró solo desde Aloha/)).toBeInTheDocument();
    expect(v.queryByRole("button", { name: /quitar/i })).toBeNull();
    expect(v.getAllByRole("group", { name: "Débito o crédito" })).toHaveLength(
      1,
    );
    fireEvent.click(v.getByRole("button", { name: "Crédito" }));
    fireEvent.click(v.getByRole("button", { name: /^solicitar/i }));
    await waitFor(() =>
      expect(aloha.boletearReserva).toHaveBeenCalledWith(
        "r1",
        expect.objectContaining({ medio_de_pago: "credito" }),
      ),
    );
  });

  it("en efectivo no pregunta con qué tarjeta", async () => {
    conCobros([pagada("efectivo")]);
    pintar(<PantallaDeCabanas solicita />);
    const v = await abrirVentana();
    expect(v.queryByRole("group", { name: "Débito o crédito" })).toBeNull();
  });

  it("si Aloha avisó un pago y no se pudo leer, lo dice", async () => {
    conCobros([], 2);
    pintar(<PantallaDeCabanas solicita />);
    expect(
      await screen.findByText(/Hay 2 pagos de Aloha que todavía no se pueden/),
    ).toBeInTheDocument();
  });
});

describe("la caja de recepción", () => {
  it("marca la tarjeta en los movimientos del turno, también la de un abono", async () => {
    vi.mocked(caja.getCaja).mockResolvedValue({
      abierta: {
        id: 7,
        abierta_por_nombre: "Ana",
        abierta_en: "2026-12-28T12:00:00Z",
        sencillo_inicial: 0,
        movimientos: [],
        retiros: [],
        entradas: [
          {
            id: "pago-9",
            clase: "cabana",
            titulo: "Cabaña para 4 · Ana Soto",
            detalle: null,
            monto: 130000,
            medio: "tarjeta",
            creado_en: "2026-12-28T18:42:00Z",
            documento: "al_check_in",
            folio: null,
            tarjeta_de: 9,
          },
        ],
      },
    });
    pintar(<CajaDeRecepcion nombre="Ana" />);
    expect(await screen.findByText("Al check-in")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Débito" }));
    await waitFor(() =>
      expect(cobros.marcarTarjeta).toHaveBeenCalledWith(9, "debito"),
    );
  });

  it("al abrir, avisa el efectivo de Aloha para no sumarlo al sencillo", async () => {
    vi.mocked(caja.getCaja).mockResolvedValue({
      abierta: null,
      esperando: { cuantos: 2, efectivo: 50000, tarjetas: 90000 },
    });
    pintar(<CajaDeRecepcion nombre="Ana" />);
    expect(
      await screen.findByText(/No los sumes al sencillo/),
    ).toHaveTextContent("$50.000 en efectivo");
  });
});

describe("lo que cambió con la caja ya cerrada", () => {
  const cierre = (porque: caja.PagoPorDecidir["porque"]) =>
    ({
      id: 47,
      estado: "por_revisar",
      cuadre: { lineas: [] },
      revisiones: [],
      por_decidir: [
        {
          id: 9,
          codigo: "VDSQ-001046",
          huesped: "Luis Pérez",
          cabana: "Cabaña 14",
          monto: 222000,
          medio: "tarjeta",
          registrado_en: "2026-12-28T18:42:00Z",
          pagado_el: "2026-12-27",
          porque,
        },
      ],
    }) as unknown as caja.CierreDeCaja;

  it("anulado después del cierre: se quita o se deja", async () => {
    const onCambio = vi.fn();
    const nuevo = cierre("anulado");
    vi.mocked(caja.decidirPagoDeAloha).mockResolvedValue(nuevo);
    pintar(<PagosPorDecidir cierre={cierre("anulado")} onCambio={onCambio} />);
    expect(screen.getByRole("button", { name: "Dejarlo" })).toBeEnabled();
    fireEvent.click(
      screen.getByRole("button", { name: "Quitarlo del cierre" }),
    );
    await waitFor(() =>
      expect(caja.decidirPagoDeAloha).toHaveBeenCalledWith(47, 9, false),
    );
    await waitFor(() => expect(onCambio).toHaveBeenCalled());
  });

  it("anotado tarde, con fecha de ayer: se suma o no es de esta caja", async () => {
    vi.mocked(caja.decidirPagoDeAloha).mockResolvedValue(cierre("otro_dia"));
    pintar(<PagosPorDecidir cierre={cierre("otro_dia")} onCambio={vi.fn()} />);
    expect(screen.getByText(/con fecha 27-12/)).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Sumarlo a este cierre" }),
    );
    await waitFor(() =>
      expect(caja.decidirPagoDeAloha).toHaveBeenCalledWith(47, 9, true),
    );
  });

  it("mientras falte decidir, no se puede aprobar", () => {
    pintar(<AprobarElCierre cierre={cierre("doble")} onCambio={vi.fn()} />);
    expect(
      screen.getByText("Primero decide los pagos de Aloha, arriba."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Aprobar/ })).toBeNull();
  });
});
