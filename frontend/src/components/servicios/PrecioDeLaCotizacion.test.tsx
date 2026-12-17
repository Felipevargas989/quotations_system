// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildQuotationPrintDoc } from "../../utils/quotationPrintDoc";
import {
  LineasDelPrecio,
  precioParaLaCuenta,
  TarjetaDePrecio,
} from "./PrecioDeLaCotizacion";

// EL MONTO CERRADO (doc 27; Felipe, 17-12-2026), con la 883.
afterEach(cleanup);

const montar = (cargo: string, montoCerrado: number | null = null) => {
  const onMontoCerrado = vi.fn();
  render(
    <TarjetaDePrecio
      cargo={cargo}
      tipo="%"
      onTipo={vi.fn()}
      descuento={0}
      onDescuento={vi.fn()}
      montoCerrado={montoCerrado}
      onMontoCerrado={onMontoCerrado}
      subtotal={9708000}
      totalConIva={9708000}
    />,
  );
  return onMontoCerrado;
};

describe("la tarjeta del precio", () => {
  it("al prenderlo parte en lo que se cobra hoy, y al apagarlo se quita", () => {
    const prender = montar("administrador");
    expect(screen.getByText("Descuento")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("switch"));
    expect(prender).toHaveBeenCalledWith(9708000);
    cleanup();

    const apagar = montar("administrador", 11890000);
    expect(screen.queryByText("Descuento")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("switch"));
    expect(apagar).toHaveBeenCalledWith(null);
  });

  it("otro cargo lo ve sin poder moverlo, y solo si está puesto", () => {
    montar("vendedor");
    expect(screen.queryByRole("switch")).not.toBeInTheDocument();
    cleanup();
    const mover = montar("operaciones", 11890000);
    fireEvent.click(screen.getByRole("switch"));
    expect(mover).not.toHaveBeenCalled();
  });
});

describe("lo que se guarda y lo que se lee", () => {
  it("un solo modo a la vez", () => {
    expect(precioParaLaCuenta("%", 10, 11890000)).toEqual({
      discount_percentage: 0,
      discount_amount: 0,
      monto_cerrado: 11890000,
    });
    expect(precioParaLaCuenta("$", 5000, null)).toEqual({
      discount_percentage: 0,
      discount_amount: 5000,
      monto_cerrado: null,
    });
  });

  it("el ajuste a favor sale con su más", () => {
    render(<LineasDelPrecio rebaja={-2182000} subtotal={9708000} cerrado />);
    expect(screen.getByText("Ajuste por monto cerrado")).toBeInTheDocument();
    expect(screen.getByText("+$2.182.000")).toBeInTheDocument();
  });

  it("la hoja del cliente trae un solo precio: el total", () => {
    const { body } = buildQuotationPrintDoc(
      {
        quotation_number: 883,
        people_count: 160,
        created_at: "2026-12-14",
        event_date: "2026-12-17",
        total_amount: 11890000,
        subtotal_amount: 9708000,
        monto_cerrado: 11890000,
        items: {
          fixed_services: [{ nombre: "Músicos", precio: 350000, quantity: 2 }],
          variable_services: [
            {
              category: "Cena",
              people: 100,
              items: [{ nombre: "Cena buffet", precio: 37400, quantity: 1 }],
            },
          ],
        } as never,
      },
      { name: "Empresa" },
      null,
    );
    expect(body).toContain("Músicos");
    expect(body).toContain("Cena buffet");
    expect(body).toContain("11.890.000");
    expect(body).not.toContain("700.000");
    expect(body).not.toContain("37.400");
    expect(body).not.toContain("2.182.000");
  });
});
