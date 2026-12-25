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
import NuevoChat, { type AQuien } from "./NuevoChat";

const escribirPrimero = vi.fn();
const DOS = [
  { id: 1, nombre: "5424", tipo: "whatsapp" },
  { id: 4, nombre: "8585", tipo: "whatsapp" },
];
let canales = DOS;
vi.mock("../../services/conversaciones.service", () => ({
  escribirPrimero: (d: unknown) => escribirPrimero(d) as unknown,
  getOpcionesDeNuevoChat: () =>
    Promise.resolve({
      canales,
      plantillas: [
        {
          id: "retomar_consulta",
          titulo: "Retomar una consulta",
          texto: "Hola {{1}}, tu consulta sobre {{2}}. ¿Te interesa?",
          temas: [],
        },
        {
          id: "cotizacion_o_reserva",
          titulo: "Cotización o reserva",
          texto: "Hola {{1}}, por tu {{2}}.",
          temas: ["cotización", "reserva"],
        },
      ],
    }),
}));

const onAbrir = vi.fn();
const onCerrar = vi.fn();
const pintar = (para?: AQuien) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <NuevoChat para={para} onAbrir={onAbrir} onCerrar={onCerrar} />
    </QueryClientProvider>,
  );
const boton = () => screen.getByRole("button", { name: "Enviar" });

beforeEach(() => {
  vi.clearAllMocks();
  canales = DOS;
});
afterEach(cleanup);

it("muestra el mensaje como llega y lo manda con el número limpio", async () => {
  const chat = { id: 9 };
  escribirPrimero.mockResolvedValue({
    conversacion: chat,
    enviado: true,
    abierto: false,
    motivo: null,
  });
  pintar();
  fireEvent.click(await screen.findByRole("radio", { name: "8585" }));
  fireEvent.change(screen.getByLabelText("Teléfono"), {
    target: { value: "9 1234 5678" },
  });
  fireEvent.change(screen.getByLabelText("Nombre"), {
    target: { value: "Ana" },
  });
  expect(boton()).toBeDisabled();
  fireEvent.change(screen.getByLabelText("Su consulta sobre…"), {
    target: { value: "cabañas" },
  });
  expect(
    screen.getByText("Hola Ana, tu consulta sobre cabañas. ¿Te interesa?"),
  ).toBeInTheDocument();
  fireEvent.click(boton());
  await waitFor(() => expect(onAbrir).toHaveBeenCalledWith(chat));
  expect(escribirPrimero).toHaveBeenCalledWith({
    canal: 4,
    telefono: "+56912345678",
    nombre: "Ana",
    plantilla: "retomar_consulta",
    tema: "cabañas",
  });
});

it("con un solo número no hay nada que elegir: dice desde cuál sale", async () => {
  canales = [DOS[1]];
  pintar();
  expect(await screen.findByText("Sale desde el")).toHaveTextContent(
    "Sale desde el 8585",
  );
  expect(screen.queryByRole("radio", { name: "8585" })).toBeNull();
});

it("desde un chat viene lleno, y si falla no se cierra", async () => {
  escribirPrimero.mockResolvedValue({
    conversacion: null,
    enviado: false,
    abierto: false,
    motivo: "Meta todavía no aprueba esa plantilla para este número.",
  });
  pintar({ canal: 4, telefono: "+56912345678", nombre: "Ana" });
  expect(await screen.findByLabelText("Teléfono")).toHaveValue(
    "+56 9 1234 5678",
  );
  expect(screen.getByRole("radio", { name: "8585" })).toBeChecked();
  fireEvent.click(screen.getByRole("radio", { name: "Cotización o reserva" }));
  fireEvent.click(screen.getByRole("radio", { name: "Reserva" }));
  expect(screen.getByText("Hola Ana, por tu reserva.")).toBeInTheDocument();
  fireEvent.click(boton());
  await waitFor(() => expect(escribirPrimero).toHaveBeenCalled());
  expect(onCerrar).not.toHaveBeenCalled();
});
