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
import * as deRecepcion from "../../services/solicitudes.service";
import type { Solicitud } from "../../services/solicitudes.service";
import { toast } from "../../components/toast/Toast";
import AvisoDeCobros from "./AvisoDeCobros";
import PantallaDeCabanas from "./PantallaDeCabanas";

// «CABAÑAS» DE RECEPCIÓN EN TRES BLOQUES (doc 26 §7.1; Felipe, 16-12-2026).

vi.mock("../../services/cobros.service", () => ({
  getCobros: vi.fn(),
  registrarPago: vi.fn(() => Promise.resolve({})),
  marcarSinCobro: vi.fn(() => Promise.resolve({})),
}));
vi.mock("../../services/aloha.service", () => ({
  getPorBoletearAloha: vi.fn(),
  boletearReserva: vi.fn(() => Promise.resolve({ solicitud: {} })),
  getContactoDeReserva: vi.fn(() => Promise.resolve({ telefono: null })),
}));
vi.mock("../../services/solicitudes.service", () => ({
  aprobarSolicitud: vi.fn(() =>
    Promise.resolve({ documento: { estado: "emitido", folio: 900 } }),
  ),
  rechazarSolicitud: vi.fn(() => Promise.resolve({})),
}));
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
  emite = false,
  solicitudes,
}: {
  reservas?: CobroDeCabana[];
  proximas?: CobroDeCabana[];
  pendientes?: ReservaPorBoletear[];
  aviso?: boolean;
  emite?: boolean;
  solicitudes?: Solicitud[];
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
      {aviso ? (
        <AvisoDeCobros />
      ) : (
        <PantallaDeCabanas solicita={!emite} solicitudes={solicitudes} />
      )}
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
    await screen.findByText("1");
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
    expect(b.getByText("2 · 1 solicitada")).toBeInTheDocument();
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

// EL PAGO Y SU DOCUMENTO EN UN PASO (doc 26 §7.2).
describe("Registrar pago y solicitar boleta", () => {
  const SIN_DOCUMENTO = {
    por_pedir: 0,
    pide_monto: false,
    en_camino: false,
    boleteado: 0,
    pagado: 0,
    tipo: null,
  };
  // La 992: $144.738 de Airbnb antes de llegar y $30.000 de extras.
  const la992 = (c: Partial<CobroDeCabana> = {}) =>
    cobro({
      total: 174738,
      pagado_antes: 144738,
      falta: 30000,
      correo: "ana@correo.cl",
      documento: { ...SIN_DOCUMENTO, por_pedir: 144738, pagado: 144738 },
      ...c,
    });
  const elegir = (de: string, que: string) => {
    fireEvent.click(screen.getByRole("button", { name: de }));
    fireEvent.click(screen.getByRole("button", { name: que }));
  };
  const abrir = async (boton: string) => {
    fireEvent.click(await screen.findByRole("button", { name: boton }));
    return screen.findByRole("dialog");
  };

  it("un botón: entra a la caja y pide la boleta por todo lo pagado", async () => {
    pintar({ reservas: [la992()] });
    const v = await abrir("Registrar pago");
    expect(v).toHaveTextContent("Boleta por el total $174.738");
    const boton = screen.getByRole("button", {
      name: "Registrar pago y solicitar boleta",
    });
    expect(boton).toBeDisabled();
    elegir("Elige cómo pagó", "Débito");
    fireEvent.click(boton);
    await waitFor(() =>
      expect(aloha.boletearReserva).toHaveBeenCalledWith("r1", {
        correo: "ana@correo.cl",
        medio_de_pago: "debito",
        tipo: "boleta",
      }),
    );
    expect(cobros.registrarPago).toHaveBeenCalledWith(
      "r1",
      expect.objectContaining({ monto: 30000, medio: "debito" }),
    );
    expect(
      vi.mocked(cobros.registrarPago).mock.invocationCallOrder[0],
    ).toBeLessThan(
      vi.mocked(aloha.boletearReserva).mock.invocationCallOrder[0],
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("la que aún debe no se puede pedir abajo, sin lo que falta cobrar", async () => {
    pintar({
      reservas: [la992()],
      pendientes: [porPedir({ reserva_id: "r1" })],
    });
    expect(
      await screen.findByRole("button", { name: "Registrar pago" }),
    ).toBeInTheDocument();
    expect(await screen.findByText("Al día")).toBeInTheDocument();
  });

  it("si la solicitud no sale, el pago queda y lo dice", async () => {
    vi.mocked(aloha.boletearReserva).mockRejectedValueOnce(new Error("x"));
    pintar({ reservas: [la992()] });
    await abrir("Registrar pago");
    elegir("Elige cómo pagó", "Débito");
    fireEvent.click(
      screen.getByRole("button", { name: "Registrar pago y solicitar boleta" }),
    );
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        expect.stringContaining("no se pudo solicitar"),
      ),
    );
    expect(toast.success).toHaveBeenCalledWith(
      "Cabaña 7: $30.000 registrados en la caja",
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("sin correo no sale, y la factura pide sus datos", async () => {
    pintar({ reservas: [la992({ correo: null })] });
    await abrir("Registrar pago");
    elegir("Elige cómo pagó", "Débito");
    expect(screen.getByText("Falta el correo del huésped.")).toBeVisible();
    elegir("Boleta", "Factura");
    expect(
      screen.getByRole("button", {
        name: "Registrar pago y solicitar factura",
      }),
    ).toBeDisabled();
    expect(screen.getByText("Faltan datos de la factura.")).toBeVisible();
  });

  it("si el pago falla, no se pide nada", async () => {
    vi.mocked(cobros.registrarPago).mockRejectedValueOnce(new Error("x"));
    pintar({ reservas: [la992()] });
    await abrir("Registrar pago");
    elegir("Elige cómo pagó", "Débito");
    fireEvent.click(
      screen.getByRole("button", { name: "Registrar pago y solicitar boleta" }),
    );
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(aloha.boletearReserva).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("ya pagada: solo se pide el documento, sin cobrar", async () => {
    pintar({
      reservas: [
        la992({
          estado: "pagada",
          falta: 0,
          registrado: 30000,
          documento: { ...SIN_DOCUMENTO, por_pedir: 174738, pagado: 174738 },
          pagos: [
            {
              id: 1,
              monto: 30000,
              medio: "debito",
              registrado_en: "2026-12-16T22:40:00Z",
              registrado_por_nombre: "Rosa",
            },
          ],
        }),
      ],
      pendientes: [porPedir({ reserva_id: "r1" })],
    });
    expect(await screen.findByText(/\$30\.000 débito · /)).toBeInTheDocument();
    // No se repite en «Pendientes».
    expect(await screen.findByText("Al día")).toBeInTheDocument();
    await abrir("Solicitar");
    fireEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Solicitar boleta",
      }),
    );
    await waitFor(() => expect(aloha.boletearReserva).toHaveBeenCalled());
    expect(cobros.registrarPago).not.toHaveBeenCalled();
  });

  it("la fila dice en qué va: solicitada o emitida", async () => {
    const resuelta = {
      estado: "pagada",
      falta: 0,
      registrado: 130000,
    } as const;
    pintar({
      reservas: [
        cobro({
          ...resuelta,
          documento: {
            ...SIN_DOCUMENTO,
            en_camino: true,
            boleteado: 130000,
            tipo: 39,
          },
        }),
        cobro({
          ...resuelta,
          reserva_id: "r2",
          documento: { ...SIN_DOCUMENTO, boleteado: 130000, tipo: 33 },
        }),
      ],
    });
    expect(await screen.findByText("Solicitada")).toBeInTheDocument();
    expect(screen.getByText("Emitida")).toBeInTheDocument();
  });

  it("con una solicitud en camino, el pago entra y no se pide otra", async () => {
    pintar({
      reservas: [
        la992({
          documento: {
            ...SIN_DOCUMENTO,
            en_camino: true,
            boleteado: 144738,
            pagado: 144738,
          },
        }),
      ],
    });
    const v = await abrir("Registrar pago");
    expect(v).toHaveTextContent("ya está solicitada");
    elegir("Elige cómo pagó", "Débito");
    fireEvent.click(within(v).getByRole("button", { name: "Registrar pago" }));
    await waitFor(() => expect(cobros.registrarPago).toHaveBeenCalled());
    expect(aloha.boletearReserva).not.toHaveBeenCalled();
  });
});

// LA MISMA PANTALLA PARA QUIEN EMITE (doc 26 §7.4; Felipe, 17-12-2026).
describe("Cabañas de quien emite", () => {
  const solicitud = (s: Partial<Solicitud> = {}): Solicitud => ({
    id: 43,
    tipo: 39,
    estado: "pendiente",
    total: 130000,
    medio_de_pago: "debito",
    correo: "ana@correo.cl",
    imprimir: false,
    para: "Cabaña 7",
    rut: null,
    lineas: [
      { descripcion: "Cabaña 7 · Alojamiento", cantidad: 1, monto: 130000 },
    ],
    turno_de_caja_id: 1,
    solicitada_por_nombre: "Rosa",
    solicitada_por_cargo: "recepcion",
    created_at: "2026-12-16T22:40:00Z",
    resuelta_por_nombre: null,
    resuelta_en: null,
    motivo_rechazo: null,
    error: null,
    documento: null,
    igual_a: null,
    origen: "cabanas",
    aloha_reserva_id: "p7",
    ...s,
  });
  const la7 = porPedir({
    reserva_id: "p7",
    codigo: "VDSQ-001027",
    numero: "7",
    en_camino: true,
    por_boletear: 0,
    boleteado: 130000,
  });
  const PENDIENTES = /^Pendientes/;

  it("cada reserva una vez, con su estado; la solicitada primero y con «Emitir»", async () => {
    pintar({
      emite: true,
      pendientes: [porPedir(), la7],
      solicitudes: [solicitud()],
    });
    const b = within(await bloque(PENDIENTES));
    expect(await b.findByText("2 · 1 solicitada")).toBeInTheDocument();
    const filas = b.getAllByRole("row").slice(1);
    expect(filas).toHaveLength(2);
    expect(filas[0]).toHaveTextContent(/Cabaña 7.*\$130\.000.*Solicitada/);
    expect(filas[1]).toHaveTextContent(/Cabaña 4.*Falta boleta/);
    expect(b.getAllByRole("button", { name: "Emitir" })).toHaveLength(2);
    expect(b.queryByRole("button", { name: "Solicitar" })).toBeNull();
  });

  it("recepción ve la misma fila «Solicitada», sin botón", async () => {
    pintar({ pendientes: [la7] });
    const b = within(await bloque(PENDIENTES));
    const fila = (await b.findByText("Solicitada")).closest("tr");
    expect(fila).toHaveTextContent(/Cabaña 7.*\$130\.000/);
    expect(within(fila as HTMLElement).queryByRole("button")).toBeNull();
  });

  it("«Emitir» de la solicitada aprueba la solicitud, no emite otra", async () => {
    pintar({ emite: true, pendientes: [la7], solicitudes: [solicitud()] });
    fireEvent.click(await screen.findByRole("button", { name: "Emitir" }));
    fireEvent.click(
      await screen.findByRole("button", { name: "Sí, emitir 1 boleta" }),
    );
    await waitFor(() =>
      expect(deRecepcion.aprobarSolicitud).toHaveBeenCalledWith(43, {
        tipo: 39,
        medio_de_pago: "debito",
        correo: "ana@correo.cl",
      }),
    );
    expect(aloha.boletearReserva).not.toHaveBeenCalled();
  });

  it("«No emitir» de la solicitada la rechaza con su motivo", async () => {
    pintar({ emite: true, pendientes: [la7], solicitudes: [solicitud()] });
    fireEvent.click(await screen.findByRole("button", { name: "No emitir" }));
    fireEvent.click(screen.getByRole("radio", { name: "Está repetida" }));
    expect(
      screen.getByText("¿Rechazar? Recepción verá que estaba repetida."),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Sí, rechazar" }));
    await waitFor(() =>
      expect(deRecepcion.rechazarSolicitud).toHaveBeenCalledWith(
        43,
        "Está repetida",
      ),
    );
  });

  it("sin permiso de aprobar, la solicitada no trae botón", async () => {
    pintar({ emite: true, pendientes: [la7] });
    expect(await screen.findByText("Solicitada")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Emitir" })).toBeNull();
  });

  it("la vendida suelta, sin reserva de Aloha, también se ve", async () => {
    pintar({
      emite: true,
      solicitudes: [solicitud({ aloha_reserva_id: null })],
    });
    const b = within(await bloque(PENDIENTES));
    expect(await b.findByText("1 × Alojamiento")).toBeInTheDocument();
    expect(b.getByRole("button", { name: "Emitir" })).toBeInTheDocument();
  });

  it("la pagada de hoy se emite arriba, sin esperar el check-in", async () => {
    const documento = {
      por_pedir: 130000,
      pide_monto: false,
      en_camino: false,
      boleteado: 0,
      pagado: 130000,
      tipo: null,
    };
    pintar({
      emite: true,
      reservas: [
        cobro({
          estado: "pagada",
          falta: 0,
          registrado: 130000,
          correo: "ana@correo.cl",
          documento,
          pagos: [
            {
              id: 1,
              monto: 130000,
              medio: "debito",
              registrado_en: "2026-12-16T22:40:00Z",
              registrado_por_nombre: "Rosa",
            },
          ],
        }),
      ],
    });
    const b = within(await bloque(/^Check-in hoy · /));
    expect(b.getByText("Falta boleta")).toBeInTheDocument();
    fireEvent.click(b.getByRole("button", { name: "Emitir" }));
    fireEvent.click(
      await screen.findByRole("button", { name: "Sí, emitir 1 boleta" }),
    );
    await waitFor(() =>
      expect(aloha.boletearReserva).toHaveBeenCalledWith(
        "r1",
        expect.objectContaining({ medio_de_pago: "debito", tipo: "boleta" }),
      ),
    );
  });

  it("debe algo y ya se pidió lo anterior: arriba se cobra, abajo se emite", async () => {
    pintar({
      emite: true,
      reservas: [
        cobro({
          reserva_id: "p7",
          documento: {
            por_pedir: 0,
            pide_monto: false,
            en_camino: true,
            boleteado: 130000,
            pagado: 130000,
            tipo: 39,
          },
        }),
      ],
      pendientes: [la7],
      solicitudes: [solicitud()],
    });
    const hoy = within(await bloque(/^Check-in hoy · /));
    expect(
      hoy.getByRole("button", { name: "Registrar pago" }),
    ).toBeInTheDocument();
    const abajo = within(await bloque(PENDIENTES));
    expect(
      await abajo.findByRole("button", { name: "Emitir" }),
    ).toBeInTheDocument();
  });
});
