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

const reservarCabana = vi.fn();
vi.mock("../../services/conversaciones.service", () => ({
  reservarCabana: (...a: unknown[]) => reservarCabana(...a) as unknown,
  descartarReserva: vi.fn(),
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

it("si no se sabe, manda a mirar en Aloha y no ofrece reservar", () => {
  pintar({ estado: "por_revisar" });
  expect(screen.getByText("Revísala en Aloha")).toBeInTheDocument();
  expect(screen.queryByText("Reservar en Aloha")).toBeNull();
});
