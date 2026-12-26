// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  agregarTelefonoDeAvisos,
  getAvisos,
  guardarAvisos,
  type Avisos,
} from "../../services/conversaciones.service";
import AvisosAlEquipo from "./AvisosAlEquipo";

vi.mock("../../services/conversaciones.service", () => ({
  getAvisos: vi.fn(),
  guardarAvisos: vi.fn(),
  mandarAvisoAhora: vi.fn(),
  agregarTelefonoDeAvisos: vi.fn(),
  quitarTelefonoDeAvisos: vi.fn(),
  getMuestraDeAvisos: vi.fn(() =>
    Promise.resolve({
      dia: "*Valle del Sol*\nLlegan hoy",
      restaurante: "Desayunos: 14",
      contingencias: "No hay ninguna.",
      pendientes: "Pendientes: 2",
      chat: "Chat por atender",
      chat_de_ejemplo: true,
    }),
  ),
  configurarCanal: vi.fn(),
  desconectarCanal: vi.fn(),
}));

const AVISOS: Avisos = {
  canales: [{ id: 7, nombre: "WhatsApp 2" }],
  canal_id: 7,
  hora: 8,
  activo: false,
  dia: true,
  pendientes: true,
  chats: true,
  restaurante: true,
  contingencias: true,
  hora_restaurante: 18,
  telefonos: [],
};
const FELIPE = {
  id: 1,
  nombre: "Felipe",
  telefono: "56911111111",
  abierta: true,
  ultimo: null,
};
const abrir = (o: Partial<Avisos> = {}) => {
  vi.mocked(getAvisos).mockResolvedValue({ ...AVISOS, ...o });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AvisosAlEquipo />
    </QueryClientProvider>,
  );
};
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(guardarAvisos).mockResolvedValue(AVISOS);
});
afterEach(cleanup);

it("sin nadie en la lista no se enciende", async () => {
  abrir();
  const encender = await screen.findByRole("switch", {
    name: "Avisos al equipo",
  });
  expect((encender as HTMLButtonElement).disabled).toBe(true);
  expect(screen.getByRole("button", { name: /Agregar a una/ })).toBeTruthy();
});

it("la muestra se ve como llega, con sus negritas", async () => {
  abrir({ telefonos: [FELIPE] });
  fireEvent.click(await screen.findByRole("button", { name: "Ver muestra" }));
  expect((await screen.findByText("Valle del Sol")).tagName).toBe("B");
  expect(screen.getByText("Chat (ejemplo)")).toBeTruthy();
  expect(screen.getByText("Desayunos: 14")).toBeTruthy();
  expect(screen.getByText("No hay ninguna.")).toBeTruthy();
});

it("dice a quién no le salió el último, y por qué", async () => {
  abrir({
    activo: true,
    telefonos: [
      {
        ...FELIPE,
        ultimo: {
          error: "Falta la plantilla",
          created_at: "2026-12-24T11:00:00Z",
        },
      },
    ],
  });
  expect(await screen.findByText(/Falta la plantilla/)).toBeTruthy();
});

it("se agrega otra persona, y se ve si le falta escribir «aviso»", async () => {
  vi.mocked(agregarTelefonoDeAvisos).mockResolvedValue({
    ...AVISOS,
    telefonos: [
      FELIPE,
      {
        id: 4,
        nombre: "Camila",
        telefono: "56922222222",
        abierta: false,
        ultimo: null,
      },
    ],
  });
  abrir({ telefonos: [FELIPE] });
  fireEvent.click(
    await screen.findByRole("button", { name: /Agregar a otra/ }),
  );
  fireEvent.change(screen.getByLabelText("Nombre"), {
    target: { value: "Camila" },
  });
  fireEvent.change(screen.getByLabelText("Su WhatsApp"), {
    target: { value: "9 2222 2222" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Agregar" }));
  expect(await screen.findByText("Falta su «aviso»")).toBeTruthy();
  expect(screen.getByText("Al día")).toBeTruthy();
  expect(vi.mocked(agregarTelefonoDeAvisos).mock.calls[0][0]).toEqual({
    nombre: "Camila",
    telefono: "56922222222",
  });
});
