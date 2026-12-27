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
import type { FilaDeSeguimiento } from "../services/revisarSeguimientos.service";
import RevisarSeguimientos from "./RevisarSeguimientos";

const escribir = vi.fn();
const porCorreo = vi.fn();
const porWhatsapp = vi.fn();
const anotar = vi.fn();
const actualizar = vi.fn();
vi.mock("../services/revisarSeguimientos.service", () => ({
  escribirSeguimiento: (id: string) => escribir(id) as unknown,
  enviarPorCorreo: (id: string, c: unknown) => porCorreo(id, c) as unknown,
  enviarPorWhatsapp: (id: string) => porWhatsapp(id) as unknown,
}));
vi.mock("../services/quotationFollowups.service", () => ({
  createFollowup: (p: unknown) => anotar(p) as unknown,
}));
vi.mock("../services/quotations.service", () => ({
  updateQuotation: (p: unknown, id: string) => actualizar(p, id) as unknown,
}));

const fila = (f: Partial<FilaDeSeguimiento>): FilaDeSeguimiento => ({
  id: "q1",
  quotation_number: 517,
  cliente: "Ana",
  contacto: "Ana",
  telefono: "+56912345678",
  evento: "2027-01-17",
  grupo: "enviar",
  via: "correo",
  porque: null,
  motivo: null,
  van: 0,
  ultimo: null,
  chat: null,
  texto: null,
  ...f,
});
const WHATSAPP = fila({
  id: "q2",
  quotation_number: 775,
  via: "whatsapp",
  porque: "no tiene correo",
  texto: "Hola Gloria",
});
const NO_RESPONDE = fila({
  id: "q3",
  quotation_number: 822,
  grupo: "llamar",
  via: null,
  van: 5,
  motivo: "Lleva 5 seguimientos y no responde",
});
const abrir = (...filas: FilaDeSeguimiento[]) =>
  render(
    <MemoryRouter>
      <QueryClientProvider client={new QueryClient()}>
        <RevisarSeguimientos filas={filas} onCerrar={vi.fn()} />
      </QueryClientProvider>
    </MemoryRouter>,
  );

beforeEach(() => {
  escribir.mockResolvedValue({
    motivo: null,
    grupo: "enviar",
    correo: {
      buzon: "contacto@valledelsolquillon.cl",
      para: "ana@example.com",
      cc: [],
      sobre: "m1",
      asunto: "Cotización",
      texto: "Hola Ana",
      resumen: "",
      nota: "",
      queda_de_borrador: false,
      hilo: [
        {
          id: "m1",
          de: "ana@example.com",
          fecha: "2026-12-01T12:00:00Z",
          texto: "Quiero cotizar",
        },
      ],
    },
  });
  porCorreo.mockResolvedValue({
    accion: "enviado",
    para: "ana@example.com",
    buzon: "contacto@valledelsolquillon.cl",
    chat: 33,
  });
  porWhatsapp.mockResolvedValue({ accion: "enviado", motivo: null, chat: 7 });
  anotar.mockResolvedValue({});
  actualizar.mockResolvedValue({ error: null });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it("muestra el correo y su hilo, y envía lo corregido", async () => {
  abrir(fila({}));
  const caja = await screen.findByLabelText("Correo de la N° 517");
  fireEvent.click(screen.getByRole("button", { name: "Ver el hilo" }));
  expect(screen.getByText("Quiero cotizar")).toBeVisible();
  expect(porCorreo).not.toHaveBeenCalled();
  fireEvent.change(caja, { target: { value: "Hola Ana, ¿sigue en pie?" } });
  fireEvent.click(screen.getByRole("button", { name: "Enviar 1" }));
  expect(
    await screen.findByRole("link", { name: "Ver en Comunicaciones" }),
  ).toHaveAttribute("href", "/conversaciones?chat=33");
  // Ya enviado, Bela no lo escribe de nuevo y sigue a la vista.
  expect(escribir).toHaveBeenCalledTimes(1);
  expect(caja).toBeInTheDocument();
  expect(porCorreo).toHaveBeenCalledWith(
    "q1",
    expect.objectContaining({ texto: "Hola Ana, ¿sigue en pie?", sobre: "m1" }),
  );
});

it("lo que se desmarca no sale, y uno que falla no frena al otro", async () => {
  porCorreo.mockRejectedValue(new Error("x"));
  abrir(fila({}), WHATSAPP, fila({ id: "q4", quotation_number: 600 }));
  await screen.findByLabelText("Correo de la N° 517");
  await screen.findByLabelText("Correo de la N° 600");
  fireEvent.click(screen.getByLabelText("Enviar la N° 600"));
  fireEvent.click(screen.getByRole("button", { name: "Enviar 2" }));
  await screen.findByText(/Enviado por WhatsApp/);
  expect(porCorreo).toHaveBeenCalledTimes(1);
  expect(porWhatsapp).toHaveBeenCalledWith("q2");
});

it("a quien no responde se le llama", async () => {
  abrir(NO_RESPONDE);
  fireEvent.click(screen.getByRole("button", { name: "Llamar" }));
  await screen.findByText("Llamada agendada para hoy");
  expect(anotar).toHaveBeenCalledWith(
    expect.objectContaining({ quotation_id: "q3", tipo: "llamada" }),
  );
});

it("si Bela lee el hilo y toca llamar, cambia de grupo", async () => {
  escribir.mockResolvedValue({
    motivo: "toca llamar: lleva 3 seguimientos y no responde.",
    grupo: "llamar",
    correo: null,
  });
  abrir(fila({}));
  expect(await screen.findByText(/No responden/)).toBeVisible();
  expect(screen.getByRole("button", { name: "Dar de baja" })).toBeVisible();
  expect(screen.queryByText("Se envían ahora")).not.toBeInTheDocument();
});

it("dar de baja pide confirmar", async () => {
  abrir(NO_RESPONDE);
  fireEvent.click(screen.getByRole("button", { name: "Dar de baja" }));
  expect(actualizar).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Sí, dar de baja" }));
  await waitFor(() =>
    expect(actualizar).toHaveBeenCalledWith(
      { quotation_status: "rechazada", loss_reason: "no_respondio" },
      "q3",
    ),
  );
});
