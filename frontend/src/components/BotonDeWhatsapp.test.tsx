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
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import BotonDeWhatsapp from "./BotonDeWhatsapp";

const ver = vi.fn();
const enviar = vi.fn();
let permisos = ["conversaciones"];
vi.mock("../contexts/AuthContext", () => ({
  useAuth: () => ({ company: { derechos: ["conversaciones"] }, permisos }),
}));
vi.mock("../services/seguimientoPorWhatsapp.service", () => ({
  verSeguimientoPorWhatsapp: (id: string) => ver(id) as unknown,
  enviarSeguimientoPorWhatsapp: (id: string, o: unknown) =>
    enviar(id, o) as unknown,
}));

const VISTA = {
  canal: { id: 4, nombre: "8585", tipo: "whatsapp" },
  telefono: "+56912345678",
  nombre: "Ana",
  texto: "Hola Ana, por la cotización N° 862",
  ya_enviado: null,
  abierto: null,
};
const abrir = () => {
  render(
    <MemoryRouter>
      <QueryClientProvider
        client={
          new QueryClient({ defaultOptions: { queries: { retry: false } } })
        }
      >
        <BotonDeWhatsapp
          donde="ficha"
          id="q1"
          numero={862}
          enlace="https://wa.me/56912345678"
        />
      </QueryClientProvider>
    </MemoryRouter>,
  );
};
const apretar = () =>
  fireEvent.click(screen.getByRole("button", { name: "WhatsApp" }));

beforeEach(() => {
  permisos = ["conversaciones"];
  ver.mockResolvedValue(VISTA);
  enviar.mockResolvedValue({ accion: "enviado", motivo: null, chat: 7 });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it("muestra el mensaje y no sale hasta apretar «Enviar»", async () => {
  abrir();
  apretar();
  await screen.findByText(VISTA.texto);
  expect(enviar).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
  await waitFor(() =>
    expect(enviar).toHaveBeenCalledWith("q1", { otra_vez: false }),
  );
});

it("avisa si ya se le escribió", async () => {
  ver.mockResolvedValue({ ...VISTA, ya_enviado: "2026-12-26T15:00:00Z" });
  abrir();
  apretar();
  await screen.findByText(/Ya se le escribió el 26 de diciembre/);
  expect(screen.getByRole("button", { name: "Enviar otra vez" })).toBeVisible();
});

it("si escribió recién, lleva a su chat", async () => {
  ver.mockResolvedValue({ ...VISTA, abierto: 7 });
  abrir();
  apretar();
  expect(
    await screen.findByRole("link", { name: "Abrir el chat" }),
  ).toHaveAttribute("href", "/conversaciones?chat=7");
});

it("sin Comunicaciones sigue el WhatsApp propio", () => {
  permisos = [];
  abrir();
  expect(screen.getByRole("link", { name: "WhatsApp" })).toHaveAttribute(
    "href",
    "https://wa.me/56912345678",
  );
});
