// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  configurarCanal,
  type Canal,
} from "../../services/conversaciones.service";
import Canales from "./Canales";

vi.mock("../../services/conversaciones.service", () => ({
  configurarCanal: vi.fn(() => Promise.resolve([])),
  desconectarCanal: vi.fn(),
  conectarCanal: vi.fn(),
  conectarWhatsapp: vi.fn(),
  getBuzones: vi.fn(() => Promise.resolve([])),
  getEquipoDeLaBandeja: vi.fn(() =>
    Promise.resolve([{ id: "c", nombre: "Camila" }]),
  ),
}));

const CANAL: Canal = {
  id: 1,
  tipo: "whatsapp",
  nombre: "WhatsApp 2",
  activo: true,
  ultimo_error: null,
  belia: "sugiere",
  cuando: "siempre",
  reserva_sola: false,
  puede_reservar: false,
  cotiza_sola: false,
  cierra_sola: false,
  escribe_primero: false,
  empresas_a: null,
  pasa_a: null,
  puede_cotizar: false,
  privado: true,
};
const ver = (ui: JSX.Element) =>
  render(
    <QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>,
  );
const abrir = (o: Partial<Canal> = {}) =>
  ver(<Canales canales={[{ ...CANAL, ...o }]} onCerrar={() => undefined} />);

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe("la configuración de un canal", () => {
  it("prende que responda sola", async () => {
    abrir();
    expect(screen.queryByText("Cuándo responde sola")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Responde sola" }));
    await waitFor(() =>
      expect(configurarCanal).toHaveBeenCalledWith(1, { belia: "sola" }),
    );
  });

  it("reservar queda con candado hasta que se pueda", () => {
    abrir();
    expect(
      screen.getByRole("switch", { name: "Reservar cabañas con cobro" }),
    ).toHaveProperty("disabled", true);
  });

  it("cotizar eventos se prende donde se puede mandar el PDF", async () => {
    abrir({ puede_cotizar: true });
    fireEvent.click(screen.getByRole("switch", { name: "Cotizar eventos" }));
    await waitFor(() =>
      expect(configurarCanal).toHaveBeenCalledWith(1, { cotiza_sola: true }),
    );
  });

  it("el cierre solo se prende por canal", async () => {
    abrir();
    fireEvent.click(
      screen.getByRole("switch", { name: "Cerrar chats sin respuesta" }),
    );
    await waitFor(() =>
      expect(configurarCanal).toHaveBeenCalledWith(1, { cierra_sola: true }),
    );
  });

  it("escribir primero se prende solo en un WhatsApp", async () => {
    abrir();
    fireEvent.click(screen.getByRole("switch", { name: "Escribir primero" }));
    await waitFor(() =>
      expect(configurarCanal).toHaveBeenCalledWith(1, {
        escribe_primero: true,
      }),
    );
    cleanup();
    abrir({ tipo: "messenger" });
    expect(
      screen.queryByRole("switch", { name: "Escribir primero" }),
    ).toBeNull();
  });

  it.each([
    [0, "pasa_a"],
    [1, "empresas_a"],
  ])("se elige a quién le queda el chat (%i: %s)", async (cual, campo) => {
    abrir();
    fireEvent.click((await screen.findAllByText("Sin asignar"))[cual]);
    fireEvent.click(await screen.findByText("Camila"));
    await waitFor(() =>
      expect(configurarCanal).toHaveBeenCalledWith(1, { [campo]: "c" }),
    );
  });

  it("con Aloha habilitado, se prende", async () => {
    abrir({ puede_reservar: true });
    fireEvent.click(
      screen.getByRole("switch", { name: "Reservar cabañas con cobro" }),
    );
    await waitFor(() =>
      expect(configurarCanal).toHaveBeenCalledWith(1, { reserva_sola: true }),
    );
  });

  it("guarda el nombre al salir, y uno vacío no", async () => {
    abrir();
    const caja = screen.getByLabelText("Nombre del canal");
    fireEvent.change(caja, { target: { value: "  " } });
    fireEvent.blur(caja);
    expect(configurarCanal).not.toHaveBeenCalled();
    fireEvent.change(caja, { target: { value: "WhatsApp Recepción" } });
    fireEvent.blur(caja);
    await waitFor(() =>
      expect(configurarCanal).toHaveBeenCalledWith(1, {
        nombre: "WhatsApp Recepción",
      }),
    );
  });
});
