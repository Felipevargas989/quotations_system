// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import Sidebar from "./Sidebar";

// EL MENÚ AGRUPADO (doc 29 §7): dos entradas sueltas y tres grupos, y nadie
// pierde una pantalla por el camino.

let rol = "administrador";
let permisos: string[] | null = null;
vi.mock("../contexts/AuthContext", async () => {
  const { permisosDe } = await import("../constants/permissions");
  return {
    useAuth: () => ({
      userRole: rol,
      permisos: permisosDe(rol as never, permisos),
      company: {
        derechos: [
          "conversaciones",
          "facturacion",
          "contabilidad",
          "calendario",
        ],
      },
    }),
  };
});
vi.mock("../services/conversaciones.service", () => ({
  getPorAtender: () => Promise.resolve({ por_atender: 3 }),
}));

const abrir = (ruta = "/dashboard") =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[ruta]}>
        <Sidebar isOpen onClose={() => {}} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
const enlaces = () =>
  screen.getAllByRole("link").map((l) => l.textContent?.replace(/\d+$/, ""));
const grupo = (nombre: string) =>
  screen.getByRole("button", { name: new RegExp(`^${nombre}`) });

afterEach(() => {
  cleanup();
  rol = "administrador";
  permisos = null;
});

describe("el menú agrupado", () => {
  it("el administrador: Dashboard, Calendario y tres grupos cerrados", () => {
    abrir();
    expect(enlaces()).toEqual(["Dashboard", "Calendario"]);
    for (const g of ["Ventas", "Operación", "Finanzas"])
      expect(grupo(g)).toHaveAttribute("aria-expanded", "false");
  });

  it("los grupos se abren de a uno, y juntos tienen las 18 pantallas", () => {
    abrir();
    const vistos = new Set(enlaces());
    for (const g of ["Ventas", "Operación", "Finanzas"]) {
      fireEvent.click(grupo(g));
      enlaces().forEach((e) => vistos.add(e));
    }
    expect(vistos.size).toBe(18);
    expect(enlaces()).toEqual([
      "Dashboard",
      "Calendario",
      "Facturación",
      "Caja de recepción",
      "Contabilidad",
    ]);
    fireEvent.click(grupo("Finanzas"));
    expect(enlaces()).toEqual(["Dashboard", "Calendario"]);
  });

  it("parte abierto el grupo de la pantalla en que se está, con ella marcada", () => {
    abrir("/caja");
    expect(grupo("Finanzas")).toHaveAttribute("aria-expanded", "true");
    expect(
      screen.getByRole("link", { name: "Caja de recepción" }),
    ).toHaveAttribute("aria-current", "page");
  });

  it("con Ventas cerrado, el grupo avisa los chats por atender", async () => {
    abrir();
    expect(await screen.findByLabelText("3 por atender")).toBeInTheDocument();
    expect(grupo("Ventas")).toHaveTextContent("3");
  });

  it("un grupo con una sola pantalla va directo", () => {
    rol = "operaciones";
    permisos = ["calendario", "caja_gastos"];
    abrir();
    expect(enlaces()).toEqual(["Calendario", "Caja de recepción"]);
    expect(screen.queryByRole("button", { name: /^Finanzas/ })).toBeNull();
  });

  it("recepción: la caja y la facturación, sin contabilidad", () => {
    rol = "recepcion";
    abrir("/facturacion");
    expect(enlaces()).toEqual([
      "Calendario",
      "Facturación",
      "Caja de recepción",
    ]);
  });
});
