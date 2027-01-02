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
import { afterEach, describe, expect, it, vi } from "vitest";
import ServiciosTab from "./ServiciosTab";

// LA PANTALLA ENTERA CON EL CASO QUE PIDIÓ EL MONTO CERRADO (doc 27;
// Felipe, 17-12-2026): la 883, aceptada y con su cuota, baja la cena de
// 160 a 100 personas y al guardar el total sigue en $11.890.000.

const pedidos = vi.hoisted(() => [] as { url: string; data: unknown }[]);
const cargo = vi.hoisted(() => ({ userRole: "administrador" }));

vi.mock("../../contexts/AuthContext", () => ({
  useAuth: () => ({ ...cargo, company: { id: 1 }, permisos: [] }),
}));
vi.mock("../../services/api", () => ({
  apiRequest: (url: string, metodo: string, data?: unknown) => {
    if (metodo === "PATCH") pedidos.push({ url, data });
    return Promise.resolve(
      url.includes("payments")
        ? { data: [{ id: "c1", amount: 11890000, status: "pendiente" }] }
        : // Unas puertas entregan la lista suelta y otras dentro de `data`.
          Object.assign([], { data: [] }),
    );
  },
}));

const caja = (category: string, people: number, precio: number) => ({
  day: 1,
  people,
  audience: "adultos",
  category,
  items: [
    { codigo: category, nombre: `${category} completo`, precio, quantity: 1 },
  ],
});
const la883 = {
  id: "q-883",
  quotation_number: 883,
  quotation_status: "aceptada",
  event_type: "Celebraciones",
  event_date: "2026-12-17T00:00:00Z",
  people_count: 160,
  children_count: 0,
  discount_percentage: 0,
  discount_amount: 0,
  tip_percentage: null,
  monto_cerrado: 11890000,
  total_amount: 11890000,
  items: {
    variable_services: [
      caja("Cóctel", 160, 16800),
      caja("Cena", 160, 37400),
      caja("Extras", 160, 3000),
    ],
    fixed_services: [
      { codigo: "40", nombre: "Salón y otros", precio: 2800000, quantity: 1 },
    ],
  },
};

const montar = (quote: object = la883) =>
  render(
    <MemoryRouter>
      <QueryClientProvider
        client={
          new QueryClient({ defaultOptions: { queries: { retry: false } } })
        }
      >
        <ServiciosTab
          quote={quote as never}
          plata={{ abonado: 0, devuelto: 0, adicional: 0 } as never}
          onSaved={vi.fn()}
        />
      </QueryClientProvider>
    </MemoryRouter>,
  );

afterEach(() => {
  cleanup();
  pedidos.length = 0;
  cargo.userRole = "administrador";
});

describe.each(["administrador", "operaciones"])(
  "Servicios con monto cerrado (%s)",
  (rol) => {
    it("cena para 100: el ajuste sube y el total no se mueve", async () => {
      cargo.userRole = rol;
      montar();
      expect(screen.getAllByText("−$62.000").length).toBeGreaterThan(0);

      const personas = screen
        .getAllByRole("textbox")
        .filter((e) => (e as HTMLInputElement).value === "160");
      // Adultos del evento, cóctel, cena y extras, en ese orden.
      expect(personas).toHaveLength(4);
      fireEvent.change(personas[2], { target: { value: "100" } });
      fireEvent.blur(personas[2]);
      expect(screen.getAllByText("+$2.182.000").length).toBeGreaterThan(0);

      fireEvent.click(screen.getByText("Guardar cambios"));
      await waitFor(() => expect(pedidos).toHaveLength(1));
      expect(pedidos[0].data).toMatchObject({
        total_amount: 11890000,
        subtotal_amount: 9708000,
        monto_cerrado: 11890000,
        discount_percentage: 0,
        discount_amount: 0,
        people_count: 160,
      });
      const { items } = pedidos[0].data as {
        items: { variable_services: { people: number }[] };
      };
      expect(items.variable_services.map((c) => c.people)).toEqual([
        160, 100, 160,
      ]);
    });
  },
);

describe("Evento realizado (caso 169)", () => {
  it("el resumen se puede bajar, pero sus tarjetas no se tocan", () => {
    montar({ ...la883, quotation_status: "realizada" });
    expect(screen.getByText("Evento congelado")).toBeInTheDocument();
    expect(screen.getByTestId("columna-resumen")).toHaveClass(
      "pointer-events-auto",
      "[&>*]:pointer-events-none",
    );
  });

  it("vivo, la columna queda como siempre", () => {
    montar();
    expect(screen.getByTestId("columna-resumen")).not.toHaveClass(
      "pointer-events-auto",
    );
  });
});
