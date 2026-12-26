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
import ProximaReserva from "./ProximaReserva";
import { esProxima, linkMandado, porDecidir, quedoAtras } from "./reservas";

const quien = vi.hoisted(() => ({
  permisos: ["conversaciones_reservar"],
}));
vi.mock("../../contexts/AuthContext", () => ({ useAuth: () => quien }));
const reservarCabana = vi.fn();
const mandarLinkDePago = vi.fn();
const liberarReserva = vi.fn();
const simularPago = vi.fn();
vi.mock("../../services/conversaciones.service", () => ({
  reservarCabana: (...a: unknown[]) => reservarCabana(...a) as unknown,
  mandarLinkDePago: (...a: unknown[]) => mandarLinkDePago(...a) as unknown,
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
  resuelta_en: null,
  una_noche: 78000,
  link_pago: null,
  link_monto: null,
  pagado: null,
  simulada: false,
  se_puede: true,
};
const pintar = (r: Partial<ReservaDelChat> = {}, mandado = false) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Reserva
        chat={7}
        reserva={{ ...RESERVA, ...r }}
        mandado={mandado}
        onCambio={vi.fn()}
      />
    </QueryClientProvider>,
  );

beforeEach(() => {
  vi.clearAllMocks();
  quien.permisos = ["conversaciones_reservar"];
  reservarCabana.mockResolvedValue({ ...RESERVA, estado: "reservada" });
});
afterEach(cleanup);

it("sin el permiso, no reserva ni manda el link", () => {
  quien.permisos = ["conversaciones"];
  pintar();
  expect(screen.getByText("Reservar y mandar link")).toBeDisabled();
  expect(screen.getByText(/Tu cargo no reserva/)).toBeInTheDocument();
  cleanup();
  pintar({ estado: "reservada" });
  expect(screen.getByText("Mandar link de pago")).toBeDisabled();
  expect(screen.getByText("Liberar cabaña")).toBeDisabled();
});

it("no reserva hasta que se confirma", async () => {
  pintar();
  expect(screen.getByText(/5 de enero al 7 de enero/)).toBeInTheDocument();
  fireEvent.click(screen.getByText("Reservar y mandar link"));
  expect(reservarCabana).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Sí, reservar"));
  await waitFor(() => expect(reservarCabana).toHaveBeenCalledWith(7, 3));
});

it("apagado no deja reservar", () => {
  pintar({ se_puede: false });
  expect(screen.getByText("Reservar y mandar link")).toBeDisabled();
});

it("sin el link enviado, lo ofrece y pide confirmar con el monto", async () => {
  mandarLinkDePago.mockResolvedValue(RESERVA);
  pintar({ estado: "reservada", vence_en: "2099-12-25T15:00:00Z" });
  expect(screen.getByText(/Falta mandar el link/)).toBeInTheDocument();
  fireEvent.click(screen.getByText("Mandar link de pago"));
  expect(screen.getByText(/\$78\.000, una noche/)).toBeInTheDocument();
  expect(mandarLinkDePago).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Sí, mandar"));
  await waitFor(() => expect(mandarLinkDePago).toHaveBeenCalledWith(7, 3));
});

it("con el link enviado, no lo ofrece de nuevo", () => {
  pintar(
    {
      estado: "reservada",
      link_pago: "https://x/1",
      vence_en: "2099-12-25T15:00:00Z",
    },
    true,
  );
  expect(screen.getByText(/Link enviado/)).toBeInTheDocument();
  expect(screen.queryByText("Mandar link de pago")).toBeNull();
});

it("sabe si el link le salió al cliente", () => {
  const r = { ...RESERVA, link_pago: "https://x/1" };
  const m = (estado: "enviado" | "fallo") => [
    { sentido: "sale" as const, estado, texto: "Paga aquí: https://x/1" },
  ];
  expect(linkMandado(r, m("enviado"))).toBe(true);
  expect(linkMandado(r, m("fallo"))).toBe(false);
  expect(linkMandado(RESERVA, m("enviado"))).toBe(false);
});

it("la cancelada se va cuando la conversación sigue", () => {
  const r = {
    ...RESERVA,
    estado: "liberada" as const,
    resuelta_en: "2026-12-24T01:00:00Z",
  };
  expect(quedoAtras(r, [{ enviado_en: "2026-12-24T00:00:00Z" }])).toBe(false);
  expect(quedoAtras(r, [{ enviado_en: "2026-12-24T02:00:00Z" }])).toBe(true);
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

it("pagada dice cuánto, sin botones", () => {
  pintar({ estado: "confirmada", pagado: 78000 });
  expect(screen.getByText("Pagó $78.000 de $156.000")).toBeInTheDocument();
  expect(screen.queryByRole("button")).toBeNull();
});

it("si no se sabe, manda a mirar en Aloha y no ofrece reservar", () => {
  pintar({ estado: "por_revisar" });
  expect(screen.getByText("Revísala en Aloha")).toBeInTheDocument();
  expect(screen.queryByText("Reservar y mandar link")).toBeNull();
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

it("ocupa el chat solo si hay algo que decidir", () => {
  const link = "https://pago/x";
  const ya = [
    {
      sentido: "sale" as const,
      estado: "enviado" as const,
      texto: `Paga aquí: ${link}`,
      enviado_en: "2026-12-26T10:00:00Z",
    },
  ];
  const ahora = Date.parse("2026-12-26T11:00:00Z");
  const r = (v: Partial<ReservaDelChat>) => ({ ...RESERVA, ...v });
  const late = (estado: "pedido" | "por_pagar" | "pagado") =>
    r({
      estado: "confirmada",
      late: { id: 1, estado, monto: 39000, link_pago: link } as never,
    });
  expect(porDecidir(r({}), ya, ahora)).toBe(true);
  const tomada = { estado: "reservada", link_pago: link } as const;
  expect(porDecidir(r(tomada), [], ahora)).toBe(true);
  expect(porDecidir(r(tomada), ya, ahora)).toBe(false);
  expect(
    porDecidir(r({ ...tomada, vence_en: "2026-12-26T10:30:00Z" }), ya, ahora),
  ).toBe(true);
  expect(porDecidir(r({ estado: "confirmada" }), ya, ahora)).toBe(false);
  expect(porDecidir(late("pedido"), ya, ahora)).toBe(true);
  expect(porDecidir(late("por_pagar"), [], ahora)).toBe(true);
  expect(porDecidir(late("por_pagar"), ya, ahora)).toBe(false);
  expect(porDecidir(late("pagado"), ya, ahora)).toBe(false);
});

it("en la ficha va la tomada hasta el día de salida, y se abre al apretarla", () => {
  const r = { ...RESERVA, estado: "confirmada" as const };
  expect(esProxima(r, new Date("2027-01-07T20:00:00Z"))).toBe(true);
  expect(esProxima(r, new Date("2027-01-08T20:00:00Z"))).toBe(false);
  expect(esProxima(RESERVA, new Date("2027-01-01T20:00:00Z"))).toBe(false);
  const onVer = vi.fn();
  render(<ProximaReserva r={r} abierta={false} onVer={onVer} />);
  fireEvent.click(screen.getByRole("button", { name: /Confirmada/ }));
  expect(onVer).toHaveBeenCalled();
});
