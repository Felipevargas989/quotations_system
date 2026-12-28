// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import Sidebar from "./Sidebar";

// EL MENÚ FIJO CON TÍTULOS (doc 29 §7): todo a la vista, por secciones, y
// nadie pierde una pantalla por el camino.

let rol = "administrador";
let permisos: string[] | null = null;
vi.mock("../contexts/AuthContext", async () => {
  const { permisosDe } = await import("../constants/permissions");
  return {
    useAuth: () => ({
      user: { email: "ana@eventia.cl" },
      userName: "Ana Rojas",
      signOut: () => Promise.resolve(),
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
const seccion = (nombre: string) =>
  within(screen.getByRole("group", { name: nombre }))
    .getAllByRole("link")
    .map((l) => l.textContent);

afterEach(() => {
  cleanup();
  localStorage.clear();
  rol = "administrador";
  permisos = null;
});

describe("el menú fijo", () => {
  it("el administrador ve las 18 pantallas sin abrir nada", () => {
    abrir();
    expect(enlaces()).toHaveLength(18);
    expect(enlaces().slice(0, 2)).toEqual(["Dashboard", "Calendario"]);
    expect(seccion("Ventas")).toHaveLength(7);
    expect(seccion("Operación")).toHaveLength(6);
    expect(seccion("Finanzas")).toEqual([
      "Facturación",
      "Caja de recepción",
      "Contabilidad",
    ]);
  });

  it("marca la pantalla en que se está, y solo esa", () => {
    abrir("/caja");
    const marcadas = screen
      .getAllByRole("link")
      .filter((l) => l.getAttribute("aria-current") === "page");
    expect(marcadas.map((l) => l.textContent)).toEqual(["Caja de recepción"]);
  });

  it("avisa los chats por atender en Comunicaciones", async () => {
    abrir();
    const aviso = await screen.findByLabelText("3 por atender");
    expect(aviso.closest("a")).toHaveAttribute("href", "/conversaciones");
  });

  it("achicado, cada ícono dice su nombre, y se recuerda", () => {
    localStorage.setItem("eventia.menu.chico", "no");
    abrir();
    fireEvent.click(screen.getByRole("button", { name: "Achicar el menú" }));
    expect(screen.getByRole("link", { name: "Cotizaciones" })).toHaveAttribute(
      "title",
      "Cotizaciones",
    );
    cleanup();
    abrir();
    expect(
      screen.getByRole("button", { name: "Agrandar el menú" }),
    ).toBeInTheDocument();
  });

  it("cada cargo ve solo lo suyo: operaciones con la caja", () => {
    rol = "operaciones";
    permisos = ["calendario", "caja_gastos"];
    abrir();
    expect(enlaces()).toEqual(["Calendario", "Caja de recepción"]);
    expect(screen.queryByRole("group", { name: "Ventas" })).toBeNull();
  });

  it("recepción: la caja y la facturación, sin contabilidad", () => {
    rol = "recepcion";
    abrir("/facturacion");
    expect(seccion("Finanzas")).toEqual(["Facturación", "Caja de recepción"]);
    expect(enlaces()).not.toContain("Dashboard");
    expect(enlaces()).not.toContain("Personal");
  });

  it("tu cuenta va al pie: Mi empresa es del administrador", () => {
    abrir();
    fireEvent.click(screen.getByRole("button", { name: /^Tu cuenta/ }));
    expect(
      screen.getByRole("menuitem", { name: "Mi empresa" }),
    ).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByText("Cerrar sesión")).toBeNull();
    cleanup();
    rol = "recepcion";
    abrir();
    fireEvent.click(screen.getByRole("button", { name: /^Tu cuenta/ }));
    expect(screen.queryByRole("menuitem", { name: "Mi empresa" })).toBeNull();
    expect(screen.getByText("Cerrar sesión")).toBeInTheDocument();
  });
});
