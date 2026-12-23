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
import type { ReservaDelChat } from "../../services/conversaciones.service";
import Reserva from "./Reserva";
import { sinAvisoAnterior, textoDeReserva } from "./reservas";

const reservarCabana = vi.fn();
const crearLinkDePago = vi.fn();
const liberarReserva = vi.fn();
const simularPago = vi.fn();
vi.mock("../../services/conversaciones.service", () => ({
  reservarCabana: (...a: unknown[]) => reservarCabana(...a) as unknown,
  crearLinkDePago: (...a: unknown[]) => crearLinkDePago(...a) as unknown,
  liberarReserva: (...a: unknown[]) => liberarReserva(...a) as unknown,
  descartarReserva: vi.fn(),
  simularPago: (...a: unknown[]) => simularPago(...a) as unknown,
}));

const RESERVA: ReservaDelChat = {
  id: 3,
  estado: "preparada",
  cabana: "Cabaña para 2 Personas",
  tarifa: "Cabaña con desayuno",
  llegada: "2027-01-05",
  salida: "2027-01-07",
  personas: 2,
  total: 156000,
  nombre: "Ana",
  apellido: "Prueba",
  telefono: "+56911112222",
  correo: "ana@ejemplo.cl",
  vence_en: null,
  resuelta_por_nombre: null,
  una_noche: 78000,
  link_pago: null,
  link_monto: null,
  pagado: null,
  simulada: false,
  se_puede: true,
};
const onAvisar = vi.fn();
const pintar = (r: Partial<ReservaDelChat> = {}) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Reserva
        chat={7}
        reserva={{ ...RESERVA, ...r }}
        onCambio={vi.fn()}
        onAvisar={onAvisar}
      />
    </QueryClientProvider>,
  );

beforeEach(() => {
  vi.clearAllMocks();
  reservarCabana.mockResolvedValue({ ...RESERVA, estado: "reservada" });
});
afterEach(cleanup);

it("no reserva hasta que se confirma", async () => {
  pintar();
  expect(screen.getByText(/5 de enero al 7 de enero/)).toBeInTheDocument();
  fireEvent.click(screen.getByText("Reservar en Aloha"));
  expect(reservarCabana).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Sí, reservar"));
  await waitFor(() => expect(reservarCabana).toHaveBeenCalledWith(7, 3));
});

it("apagado no deja reservar", () => {
  pintar({ se_puede: false });
  expect(screen.getByText("Reservar en Aloha")).toBeDisabled();
});

it("ya reservada deja escrito el aviso, con el plazo", () => {
  pintar({ estado: "reservada", vence_en: "2026-12-25T15:00:00Z" });
  fireEvent.click(screen.getByText("Escribir el aviso"));
  expect(onAvisar).toHaveBeenCalledWith(
    expect.stringMatching(/\$156\.000.*una noche.*25 de diciembre/),
  );
});

it("el link pide confirmar, con el monto a la vista", async () => {
  crearLinkDePago.mockResolvedValue(RESERVA);
  pintar({ estado: "reservada" });
  fireEvent.click(screen.getByText("Crear link de pago"));
  expect(screen.getByText(/\$78\.000, una noche/)).toBeInTheDocument();
  expect(crearLinkDePago).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Sí, crear"));
  await waitFor(() => expect(crearLinkDePago).toHaveBeenCalledWith(7, 3));
});

it("con link, el aviso lo lleva y no se ofrece otro", () => {
  pintar({
    estado: "reservada",
    link_pago: "https://pago.ejemplo/x",
    link_monto: 78000,
  });
  expect(screen.queryByText("Crear link de pago")).toBeNull();
  fireEvent.click(screen.getByText("Escribir el aviso"));
  expect(onAvisar).toHaveBeenCalledWith(
    expect.stringMatching(/\$78\.000.*https:\/\/pago\.ejemplo\/x$/),
  );
});

it("liberar pide confirmar y recuerda el comprobante", async () => {
  liberarReserva.mockResolvedValue(RESERVA);
  pintar({ estado: "reservada", vence_en: "2020-01-01T00:00:00Z" });
  expect(screen.getByText(/Se cumplió el plazo/)).toBeInTheDocument();
  fireEvent.click(screen.getByText("Liberar cabaña"));
  expect(screen.getByText(/comprobante/)).toBeInTheDocument();
  expect(liberarReserva).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Sí, liberar"));
  await waitFor(() => expect(liberarReserva).toHaveBeenCalledWith(7, 3));
});

it("un aviso nuevo reemplaza al anterior y respeta lo demás", () => {
  const viejo = textoDeReserva(RESERVA);
  expect(sinAvisoAnterior(viejo)).toBe("");
  expect(sinAvisoAnterior(`Traigan toallas\n${viejo}`)).toBe("Traigan toallas");
});

it("pagada dice cuánto, sin botones", () => {
  pintar({ estado: "confirmada", pagado: 78000 });
  expect(screen.getByText("Pagó $78.000 de $156.000")).toBeInTheDocument();
  expect(screen.queryByRole("button")).toBeNull();
});

it("si no se sabe, manda a mirar en Aloha y no ofrece reservar", () => {
  pintar({ estado: "por_revisar" });
  expect(screen.getByText("Revísala en Aloha")).toBeInTheDocument();
  expect(screen.queryByText("Reservar en Aloha")).toBeNull();
});

it("la de un ensayo no ofrece tocar Aloha, solo simular el pago", async () => {
  simularPago.mockResolvedValue({ ok: true });
  pintar({
    estado: "reservada",
    simulada: true,
    link_pago: "https://x.invalid",
  });
  expect(screen.queryByText("Liberar cabaña")).not.toBeInTheDocument();
  expect(screen.queryByText("Reservada en Aloha")).not.toBeInTheDocument();
  fireEvent.click(screen.getByText("Simular que pagó"));
  await waitFor(() => expect(simularPago).toHaveBeenCalledWith(7, "pagar"));
});
