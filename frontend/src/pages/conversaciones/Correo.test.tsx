// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  conectarBuzon,
  desconectarBuzon,
  getCorreoCompleto,
} from "../../services/conversaciones.service";
import ConectarCorreo from "./ConectarCorreo";
import { dondeQuedo } from "./conversaciones";
import CorreoCompleto from "./CorreoCompleto";
import CorreosAfuera from "./CorreosAfuera";

vi.mock("../../services/conversaciones.service", () => ({
  conectarBuzon: vi.fn(() => Promise.resolve([])),
  desconectarBuzon: vi.fn(() => Promise.resolve([])),
  getBuzones: vi.fn(() =>
    Promise.resolve([
      { direccion: "reservas@x.cl", conectado: false, tiene_llave: true },
      { direccion: "casa@gmail.com", conectado: false, tiene_llave: false },
      {
        direccion: "camila@x.cl",
        conectado: true,
        tiene_llave: true,
        personal: true,
        solo_lo_ve: "Camila",
      },
    ]),
  ),
  getCorreoCompleto: vi.fn(() =>
    Promise.resolve({ html: "<p>Hola</p><script>malo()</script>" }),
  ),
  getCorreosAfuera: vi.fn(() =>
    Promise.resolve([
      {
        id: 1,
        de: "ventas@y.cl",
        asunto: "Más reservas",
        clase: "duda",
        motivo: "Parece alguien que nos quiere vender",
        recibido_en: "2026-12-26T03:00:00Z",
      },
      {
        id: 2,
        de: "no-reply@z.cl",
        asunto: "Aviso de abono",
        clase: "aviso",
        motivo: "Aviso automático",
        recibido_en: "2026-12-26T03:00:00Z",
      },
    ]),
  ),
}));

const ver = (ui: JSX.Element) =>
  render(
    <QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>,
  );
beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe("el correo en Comunicaciones (doc 28 §78)", () => {
  it("al cerrar dice dónde quedó el correo", () => {
    expect(dondeQuedo("Clientes/CCU")).toBe(
      "Correo guardado en «Clientes › CCU»",
    );
    expect(dondeQuedo("")).toContain("queda en la bandeja");
    expect(dondeQuedo(null)).toContain("en unos minutos");
  });

  it("conecta un buzón, salvo que falte su llave", async () => {
    ver(<ConectarCorreo alTerminar={() => undefined} />);
    fireEvent.click(await screen.findByLabelText("Conectar reservas@x.cl"));
    await vi.waitFor(() =>
      expect(vi.mocked(conectarBuzon).mock.calls[0]?.[0]).toBe("reservas@x.cl"),
    );
    expect(screen.getByLabelText("Conectar casa@gmail.com")).toHaveProperty(
      "disabled",
      true,
    );
  });

  it("uno personal dice quién lo ve, y se desconecta desde aquí", async () => {
    ver(<ConectarCorreo alTerminar={() => undefined} />);
    expect(await screen.findByText("Solo lo ve Camila")).toBeTruthy();
    fireEvent.click(screen.getByLabelText("Desconectar camila@x.cl"));
    fireEvent.click(screen.getByText("Sí, desconectar"));
    await vi.waitFor(() =>
      expect(vi.mocked(desconectarBuzon).mock.calls[0]?.[0]).toBe(
        "camila@x.cl",
      ),
    );
  });

  it("muestra lo que no entró, primero lo dudoso", async () => {
    ver(<CorreosAfuera canal={9} />);
    expect(await screen.findByText("Más reservas")).toBeTruthy();
    expect(screen.queryByText("Aviso de abono")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Avisos 1" }));
    expect(screen.getByText("Aviso de abono")).toBeTruthy();
  });

  it("el correo completo se abre encerrado, y recién al pedirlo", async () => {
    ver(<CorreoCompleto chat={7} mensaje={3} />);
    expect(getCorreoCompleto).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("Ver correo completo"));
    const marco = await screen.findByTitle("Correo completo");
    expect(marco.getAttribute("sandbox")).toBe("");
    expect(marco.getAttribute("srcdoc")).toContain("default-src 'none'");
  });
});
