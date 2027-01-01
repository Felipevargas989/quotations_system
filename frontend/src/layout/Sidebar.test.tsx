// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import Sidebar from "./Sidebar";
import { PAUSA_AL_ENTRAR, PAUSA_AL_SALIR } from "./useMenuQueSeRepliega";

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

// El navegador de mentira no trae este evento; el menú mira si es un mouse.
window.PointerEvent = class extends MouseEvent {
  readonly pointerType: string;
  constructor(tipo: string, datos: PointerEventInit = {}) {
    super(tipo, datos);
    this.pointerType = datos.pointerType ?? "";
  }
} as typeof PointerEvent;

afterEach(() => {
  cleanup();
  localStorage.clear();
  rol = "administrador";
  permisos = null;
});

describe("el menú fijo", () => {
  it("el administrador ve las 21 pantallas sin abrir nada", () => {
    abrir();
    expect(enlaces()).toHaveLength(21);
    expect(enlaces().slice(0, 2)).toEqual(["Dashboard", "Calendario"]);
    expect(seccion("Ventas")).toHaveLength(7);
    expect(seccion("Operación")).toHaveLength(6);
    expect(seccion("Finanzas")).toEqual([
      "Facturación",
      "Caja de recepción",
      "Banco",
      "Facturas recibidas",
      "Impuestos",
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

  it("parte replegado, se abre con el mouse y se repliega al alejarlo", () => {
    vi.useFakeTimers();
    abrir();
    const menu = screen.getByRole("complementary", { name: "Menú" });
    const pasar = (que: "pointerEnter" | "pointerLeave", ms: number) => {
      fireEvent[que](menu, { pointerType: "mouse" });
      act(() => vi.advanceTimersByTime(ms));
    };
    const replegado = () =>
      screen.queryByRole("button", { name: "Abrir el menú completo" }) !== null;
    expect(replegado()).toBe(true);
    // Al ir pasando no alcanza a abrirse.
    pasar("pointerEnter", PAUSA_AL_ENTRAR - 20);
    pasar("pointerLeave", PAUSA_AL_SALIR);
    expect(replegado()).toBe(true);
    pasar("pointerEnter", PAUSA_AL_ENTRAR);
    expect(replegado()).toBe(false);
    pasar("pointerLeave", PAUSA_AL_SALIR);
    expect(replegado()).toBe(true);
    // Al elegir una pantalla se repliega sin esperar.
    pasar("pointerEnter", PAUSA_AL_ENTRAR);
    fireEvent.click(screen.getByRole("link", { name: "Clientes" }));
    expect(replegado()).toBe(true);
    vi.useRealTimers();
  });

  it("se puede dejar fijo, y se recuerda", () => {
    abrir();
    const boton = () =>
      screen.getByRole("button", { name: "Dejar el menú fijo" });
    fireEvent.click(boton());
    cleanup();
    abrir();
    expect(boton()).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.queryByRole("button", { name: "Abrir el menú completo" }),
    ).toBeNull();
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
