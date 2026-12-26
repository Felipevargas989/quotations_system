// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  PantallaDePermisos,
  cambiarCanal,
  cambiarPermiso,
  cambiarTipo,
  getPermisos,
  volverAFabrica,
} from "../../services/permisos.service";
import PermisosPorCargo from "./PermisosPorCargo";
import { textoDelUltimoCambio } from "./ultimoCambio";

// LA PESTAÑA «PERMISOS POR CARGO» (doc 22): pinta lo que manda el motor,
// un interruptor por permiso y por cargo, y guarda de a uno.

vi.mock("../../services/permisos.service", () => ({
  getPermisos: vi.fn(),
  cambiarCanal: vi.fn(),
  cambiarPermiso: vi.fn(),
  cambiarTipo: vi.fn(),
  volverAFabrica: vi.fn(),
}));
vi.mock("../../components/toast/Toast", () => ({
  toast: { error: vi.fn(), warn: vi.fn(), success: vi.fn() },
}));

const celdas = (r: boolean, v: boolean, o: boolean, a: boolean) => ({
  recepcion: { prendido: r, fabrica: r },
  vendedor: { prendido: v, fabrica: v },
  operaciones: { prendido: o, fabrica: o },
  administrador: { prendido: a, fabrica: a },
});

const pantalla = (
  cambios: Partial<PantallaDePermisos> = {},
): PantallaDePermisos => ({
  cargos: ["recepcion", "vendedor", "operaciones", "administrador"],
  permisos: [
    {
      clave: "cotizaciones",
      area: "ventas",
      nombre: "Cotizaciones",
      detalle: "Entrar a Cotizaciones y enviarlas.",
      candado: null,
      celdas: celdas(true, true, true, true),
    },
    {
      clave: "postventa",
      area: "eventos",
      nombre: "Post-Venta",
      candado: "plan",
      celdas: celdas(false, false, false, false),
    },
    {
      clave: "usuarios",
      area: "administracion",
      nombre: "Gestión de usuarios y permisos",
      candado: "fijo",
      celdas: celdas(false, false, false, true),
    },
  ],
  deFabrica: true,
  ultimoCambio: null,
  ...cambios,
});

const pintar = async () => {
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <PermisosPorCargo />
    </QueryClientProvider>,
  );
  await userEvent.click(
    await screen.findByRole("button", { name: "Abrir todas" }),
  );
};

beforeEach(() => vi.mocked(getPermisos).mockResolvedValue(pantalla()));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("PermisosPorCargo", () => {
  it("filas por área, columnas por cargo, cada celda un interruptor", async () => {
    await pintar();
    expect(await screen.findByText("Ventas")).toBeInTheDocument();
    expect(screen.getByText("Eventos")).toBeInTheDocument();
    expect(screen.getByText("Administración")).toBeInTheDocument();
    expect(screen.getAllByRole("switch")).toHaveLength(12);
    expect(
      screen.getByRole("switch", { name: "Cotizaciones de Recepción" }),
    ).toHaveAttribute("aria-checked", "true");
  });

  it("cerrada dice cuántos tiene prendidos cada cargo, y se abre al tocarla", async () => {
    await pintar();
    await userEvent.click(screen.getByRole("button", { name: "Cerrar todas" }));
    expect(screen.queryAllByRole("switch")).toHaveLength(0);
    const ventas = screen.getByRole("button", { name: "Ventas" });
    expect(ventas).toHaveAttribute("aria-expanded", "false");
    expect(within(ventas.closest("tr")!).getAllByText("1 de 1")).toHaveLength(
      4,
    );
    await userEvent.click(ventas);
    expect(screen.getAllByRole("switch")).toHaveLength(4);
  });

  it("al pasar el cursor por el nombre dice qué deja hacer", async () => {
    await pintar();
    expect(screen.queryByRole("tooltip")).toBeNull();
    await userEvent.hover(screen.getByText("Cotizaciones"));
    expect(screen.getByRole("tooltip")).toHaveTextContent(
      "Entrar a Cotizaciones y enviarlas.",
    );
  });

  it("lo que el plan no trae y lo fijo del administrador vienen con candado", async () => {
    await pintar();
    const plan = await screen.findByRole("switch", {
      name: "Post-Venta de Operaciones",
    });
    expect(plan).toBeDisabled();
    expect(plan.parentElement).toHaveAttribute(
      "title",
      "No está incluido en tu plan",
    );
    expect(
      screen.getByRole("switch", {
        name: "Gestión de usuarios y permisos de Administrador",
      }),
    ).toBeDisabled();
  });

  it("un toque guarda ese permiso de ese cargo y pinta lo que vuelve", async () => {
    const despues = pantalla({ deFabrica: false });
    despues.permisos[0].celdas.recepcion = { prendido: false, fabrica: true };
    vi.mocked(cambiarPermiso).mockResolvedValue(despues);
    await pintar();
    const celda = await screen.findByRole("switch", {
      name: "Cotizaciones de Recepción",
    });
    await userEvent.click(celda);
    expect(cambiarPermiso).toHaveBeenCalledWith({
      cargo: "recepcion",
      permiso: "cotizaciones",
      prendido: false,
    });
    expect(
      await screen.findByRole("switch", { name: "Cotizaciones de Recepción" }),
    ).toHaveAttribute("aria-checked", "false");
  });

  it("«Volver a lo de fábrica»: apagado si ya está de fábrica; si no, pregunta y vuelve", async () => {
    await pintar();
    expect(
      await screen.findByRole("button", { name: "Volver a lo de fábrica" }),
    ).toBeDisabled();
    cleanup();

    vi.mocked(getPermisos).mockResolvedValue(pantalla({ deFabrica: false }));
    vi.mocked(volverAFabrica).mockResolvedValue(pantalla());
    await pintar();
    await userEvent.click(
      await screen.findByRole("button", { name: "Volver a lo de fábrica" }),
    );
    expect(volverAFabrica).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Sí, volver" }));
    expect(volverAFabrica).toHaveBeenCalledTimes(1);
  });

  it("abajo, el último cambio", async () => {
    vi.mocked(getPermisos).mockResolvedValue(
      pantalla({
        ultimoCambio: {
          quien: "Felipe",
          cuando: "2026-11-05T21:30:00Z",
          accion: "cambio",
          cargo: "recepcion",
          permiso: "cotizaciones",
          prendido: false,
        },
      }),
    );
    await pintar();
    const pie = await screen.findByText(/^Último cambio: Felipe apagó/);
    expect(within(pie).getByText(/Cotizaciones a Recepción/)).toBeTruthy();
  });

  it("el texto del último cambio, también al volver a lo de fábrica", () => {
    const nombre = (c: string) => (c === "cotizaciones" ? "Cotizaciones" : c);
    expect(textoDelUltimoCambio(null, nombre)).toBe(
      "Último cambio: ninguno, todo está de fábrica.",
    );
    expect(
      textoDelUltimoCambio(
        {
          quien: "Camila",
          cuando: "2026-11-05T21:30:00Z",
          accion: "fabrica",
          cargo: null,
          permiso: null,
          prendido: null,
        },
        nombre,
      ),
    ).toMatch(/^Último cambio: Camila volvió todo a lo de fábrica, /);
  });

  // Doc 22 §9: el bloque «Tipos de cliente», sin candados.
  it("los tipos de cliente: un interruptor por tipo y por cargo, y guarda de a uno", async () => {
    const conTipos = pantalla({
      tipos: [
        {
          id: 2,
          nombre: "Particulares",
          celdas: celdas(true, true, true, true),
        },
        { id: 4, nombre: "Empresas", celdas: celdas(false, true, true, true) },
      ],
    });
    vi.mocked(getPermisos).mockResolvedValue(conTipos);
    const despues = pantalla({
      deFabrica: false,
      tipos: [
        conTipos.tipos![0],
        {
          id: 4,
          nombre: "Empresas",
          celdas: {
            ...celdas(false, true, true, true),
            vendedor: { prendido: false, fabrica: true },
          },
        },
      ],
    });
    vi.mocked(cambiarTipo).mockResolvedValue(despues);
    await pintar();
    expect(await screen.findByText("Tipos de cliente")).toBeInTheDocument();
    expect(screen.getAllByRole("switch")).toHaveLength(20);
    // La franja dice el cargo de cada columna, y las columnas son fijas
    // (Felipe: "se ven chuecos los botones, y no veo cual es cual").
    const franja = screen.getByText("Tipos de cliente").closest("tr")!;
    expect(
      within(franja)
        .getAllByRole("cell")
        .map((c) => c.textContent),
    ).toEqual([
      expect.stringMatching(/^Tipos de cliente.*no en los chats$/),
      "Recepción",
      "Vendedor",
      "Operaciones",
      "Administrador",
    ]);
    expect(franja.closest("table")).toHaveClass("table-fixed");
    const empresasDeRecepcion = screen.getByRole("switch", {
      name: "Empresas de Recepción",
    });
    expect(empresasDeRecepcion).toHaveAttribute("aria-checked", "false");
    expect(empresasDeRecepcion).not.toBeDisabled();
    await userEvent.click(
      screen.getByRole("switch", { name: "Empresas de Vendedor" }),
    );
    expect(cambiarTipo).toHaveBeenCalledWith({
      cargo: "vendedor",
      tipo: 4,
      prendido: false,
    });
    expect(
      await screen.findByRole("switch", { name: "Empresas de Vendedor" }),
    ).toHaveAttribute("aria-checked", "false");
  });

  it("el último cambio de un tipo dice su nombre", async () => {
    vi.mocked(getPermisos).mockResolvedValue(
      pantalla({
        tipos: [
          {
            id: 7,
            nombre: "Club Adulto Mayor",
            celdas: celdas(true, true, true, true),
          },
        ],
        ultimoCambio: {
          quien: "Felipe",
          cuando: "2026-11-05T21:30:00Z",
          accion: "cambio",
          cargo: "recepcion",
          permiso: "tipo_cliente:7",
          prendido: true,
        },
      }),
    );
    await pintar();
    expect(
      await screen.findByText(
        /^Último cambio: Felipe prendió el tipo «Club Adulto Mayor» a Recepción/,
      ),
    ).toBeInTheDocument();
  });
});

describe("los canales de Conversaciones (doc 28 §14)", () => {
  const conCanal = (sinAbrir = false, editable = true) =>
    pantalla({
      permisos: [
        {
          clave: "conversaciones",
          area: "conversaciones",
          nombre: "Comunicaciones",
          candado: null,
          celdas: celdas(true, true, false, true),
        },
        {
          clave: "conversaciones_canales",
          area: "conversaciones",
          nombre: "Configurar canales y avisos",
          candado: "dueno",
          celdas: celdas(false, false, false, true),
        },
      ],
      canales: [
        {
          id: 3,
          tipo: "instagram",
          nombre: "@cuenta",
          celdas: sinAbrir
            ? celdas(false, false, false, false)
            : celdas(true, true, true, true),
          sinAbrir,
          editable,
        },
      ],
    });

  it("un interruptor por cargo", async () => {
    vi.mocked(getPermisos).mockResolvedValue(conCanal());
    vi.mocked(cambiarCanal).mockResolvedValue(conCanal());
    await pintar();
    await userEvent.click(
      await screen.findByRole("switch", { name: "@cuenta de Recepción" }),
    );
    expect(cambiarCanal).toHaveBeenCalledWith({
      cargo: "recepcion",
      canal: 3,
      prendido: false,
    });
    const sinConversaciones = screen.getByRole("switch", {
      name: "@cuenta de Operaciones",
    });
    expect(sinConversaciones).toBeDisabled();
    expect(sinConversaciones).toHaveAttribute("aria-checked", "false");
  });

  it("uno recién conectado sale apagado y se abre con su interruptor", async () => {
    vi.mocked(getPermisos).mockResolvedValue(conCanal(true));
    vi.mocked(cambiarCanal).mockResolvedValue(conCanal());
    await pintar();
    expect(await screen.findByText("Nuevo, sin abrir")).toBeInTheDocument();
    const recepcion = screen.getByRole("switch", {
      name: "@cuenta de Recepción",
    });
    expect(recepcion).toHaveAttribute("aria-checked", "false");
    await userEvent.click(recepcion);
    expect(cambiarCanal).toHaveBeenCalledWith({
      cargo: "recepcion",
      canal: 3,
      prendido: true,
    });
  });

  it("quien no puede abrirlo lo ve con candado", async () => {
    vi.mocked(getPermisos).mockResolvedValue(conCanal(true, false));
    await pintar();
    expect(
      await screen.findByRole("switch", { name: "@cuenta de Recepción" }),
    ).toBeDisabled();
  });

  it("van en su sección, debajo de los permisos, y se cuentan", async () => {
    vi.mocked(getPermisos).mockResolvedValue(conCanal());
    await pintar();
    expect(
      screen
        .getByText("Configurar canales y avisos")
        .compareDocumentPosition(screen.getByText("@cuenta")) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    const seccion = screen.getAllByRole("button", {
      name: "Comunicaciones",
    })[0];
    await userEvent.click(seccion);
    expect(
      within(seccion.closest("tr")!)
        .getAllByRole("cell")
        .slice(1)
        .map((c) => c.textContent),
    ).toEqual(["2 de 3", "2 de 3", "0 de 3", "3 de 3"]);
  });

  it("el último cambio lo dice sin nombrar un cargo", () => {
    expect(
      textoDelUltimoCambio(
        {
          quien: "Felipe",
          cuando: "2026-12-22T12:00:00Z",
          accion: "cambio",
          cargo: null,
          permiso: "canal_privado:3",
          prendido: true,
        },
        () => "el canal «@cuenta»",
      ),
    ).toContain("Felipe dejó privado el canal «@cuenta»,");
  });
});
