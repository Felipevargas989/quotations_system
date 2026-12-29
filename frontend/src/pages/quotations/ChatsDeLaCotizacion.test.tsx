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
import ChatsDeLaCotizacion from "./ChatsDeLaCotizacion";

const lista = vi.fn();
const buscar = vi.fn();
const vincular = vi.fn();
let permisos = ["conversaciones"];
vi.mock("../../services/chatsDeLaCotizacion.service", () => ({
  getChatsDeLaCotizacion: (id: string) => lista(id) as unknown,
  buscarChats: (id: string, t: string) => buscar(id, t) as unknown,
  vincularChat: (id: string, c: number) => vincular(id, c) as unknown,
}));
vi.mock("../../contexts/AuthContext", () => ({
  useAuth: () => ({ company: {}, permisos }),
}));
vi.mock("../../constants/permissions", () => ({ tieneDerecho: () => true }));

const chat = (o: object = {}) => ({
  id: 7,
  canal: "messenger",
  nombre: "Ruth Jara",
  asunto: null,
  ultimo_mensaje: "Liberamos la fecha",
  ultimo_mensaje_en: "2026-12-25T16:41:00Z",
  ultimo_sentido: "sale",
  ...o,
});
const montar = () =>
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <MemoryRouter>
        <ChatsDeLaCotizacion quotationId="q1" />
      </MemoryRouter>
    </QueryClientProvider>,
  );

beforeEach(() => {
  permisos = ["conversaciones"];
  lista.mockResolvedValue({
    chats: [chat()],
    cotizaciones_del_cliente: 2,
    se_puede_vincular: true,
  });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it("muestra el chat, lo último que se dijo y cómo abrirlo", async () => {
  montar();
  expect(await screen.findByText("Ruth Jara")).toBeInTheDocument();
  expect(screen.getByText("Messenger")).toBeInTheDocument();
  expect(screen.getByText(/Nosotros:/)).toHaveTextContent(
    "Nosotros: Liberamos la fecha",
  );
  expect(screen.getByRole("link", { name: "Abrir chat" })).toHaveAttribute(
    "href",
    "/conversaciones?chat=7",
  );
  // En otra pestaña: la cotización queda abierta.
  expect(screen.getByRole("link", { name: "Abrir chat" })).toHaveAttribute(
    "target",
    "_blank",
  );
  expect(screen.getByText(/salen en ambas/)).toBeInTheDocument();
});

it("de un correo, el asunto; y los demás chats, plegados", async () => {
  lista.mockResolvedValue({
    chats: [
      chat({ canal: "correo", asunto: "Cotización paseo" }),
      ...[1, 2, 3].map((id) => chat({ id, nombre: `Chat ${String(id)}` })),
    ],
    cotizaciones_del_cliente: 1,
    se_puede_vincular: true,
  });
  montar();
  expect(await screen.findByText("Cotización paseo")).toBeInTheDocument();
  expect(screen.queryByText("Chat 3")).not.toBeInTheDocument();
  fireEvent.click(screen.getByText("Ver los 4 chats"));
  expect(screen.getByText("Chat 3")).toBeInTheDocument();
  expect(screen.queryByText(/salen en/)).not.toBeInTheDocument();
});

it("sin chat, se busca y se vincula; el de otro cliente no", async () => {
  lista.mockResolvedValue({
    chats: [],
    cotizaciones_del_cliente: 1,
    se_puede_vincular: true,
  });
  buscar.mockResolvedValue([
    { ...chat(), es_de: null },
    { ...chat({ id: 8, nombre: "Ruth Soto" }), es_de: "Otra empresa" },
  ]);
  vincular.mockResolvedValue({ ok: true });
  montar();
  expect(await screen.findByText(/No encontramos un chat/)).toBeInTheDocument();
  fireEvent.click(screen.getByText("Vincular un chat"));
  fireEvent.change(screen.getByLabelText("Buscar un chat"), {
    target: { value: "ruth" },
  });
  expect(await screen.findByText("Ya es de Otra empresa")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Vincular" }));
  await waitFor(() => expect(vincular).toHaveBeenCalledWith("q1", 7));
  await waitFor(() => expect(lista).toHaveBeenCalledTimes(2));
});

it("quien no ve Comunicaciones no ve esta parte", () => {
  permisos = ["cotizaciones"];
  const { container } = montar();
  expect(container).toBeEmptyDOMElement();
  expect(lista).not.toHaveBeenCalled();
});
