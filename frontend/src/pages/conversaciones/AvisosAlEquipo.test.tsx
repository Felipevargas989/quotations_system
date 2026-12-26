// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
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
  telefono: "",
  hora: 8,
  activo: false,
  dia: true,
  pendientes: true,
  chats: true,
  restaurante: true,
  contingencias: true,
  hora_restaurante: 18,
  abierta: false,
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
  vi.mocked(guardarAvisos).mockResolvedValue({
    ...AVISOS,
    telefono: "56911111111",
  });
});
afterEach(cleanup);

it("sin teléfono no se enciende; al escribirlo se guarda con el país", async () => {
  abrir();
  const encender = await screen.findByRole("switch", {
    name: "Avisos al equipo",
  });
  expect((encender as HTMLButtonElement).disabled).toBe(true);
  const campo = screen.getByLabelText("WhatsApp que los recibe");
  fireEvent.change(campo, { target: { value: "9 1111 1111" } });
  fireEvent.blur(campo);
  await waitFor(() =>
    expect(guardarAvisos).toHaveBeenCalledWith(
      expect.objectContaining({
        telefono: "56911111111",
        canal_id: 7,
        activo: false,
      }),
    ),
  );
});

it("la muestra se ve como llega, con sus negritas", async () => {
  abrir({ telefono: "56911111111" });
  fireEvent.click(await screen.findByRole("button", { name: "Ver muestra" }));
  expect((await screen.findByText("Valle del Sol")).tagName).toBe("B");
  expect(screen.getByText("Chat (ejemplo)")).toBeTruthy();
  expect(screen.getByText("Desayunos: 14")).toBeTruthy();
  expect(screen.getByText("No hay ninguna.")).toBeTruthy();
});

it("dice por qué no salió el último", async () => {
  abrir({
    telefono: "56911111111",
    activo: true,
    ultimo: { error: "Falta la plantilla", created_at: "2026-12-24T11:00:00Z" },
  });
  expect(await screen.findByText(/Falta la plantilla/)).toBeTruthy();
  expect(screen.getByText(/escríbele «aviso» a Bela/)).toBeTruthy();
});

it("se agrega otra persona, y se ve si le falta escribir «aviso»", async () => {
  vi.mocked(agregarTelefonoDeAvisos).mockResolvedValue({
    ...AVISOS,
    telefono: "56911111111",
    otros: [
      {
        id: 4,
        nombre: "Camila",
        telefono: "56922222222",
        abierta: false,
        ultimo: null,
      },
    ],
  });
  abrir({ telefono: "56911111111" });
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
  expect(vi.mocked(agregarTelefonoDeAvisos).mock.calls[0][0]).toEqual({
    nombre: "Camila",
    telefono: "56922222222",
  });
});
