import { describe, expect, it } from "vitest";
import {
  contraparteDelLibro,
  diarioEnExcel,
  fechaDelLibro,
  mayorEnExcel,
  nombreDelTipo,
  queSeVe,
  rutDelLibro,
} from "./libros";

const asiento = {
  asiento: "a",
  numero: 12,
  fecha: "2026-12-30",
  tipo: "match",
  glosa: "Factura de compra N° 7",
  contraparte: "Proveedor",
  rut: "12345678",
};

describe("los libros contables", () => {
  it("escribe el RUT con su dígito, la fecha y el tipo", () => {
    expect(rutDelLibro("12345678")).toBe("12.345.678-5");
    expect(rutDelLibro(null)).toBe("");
    expect(fechaDelLibro("2026-12-30")).toBe("30-12-2026");
    expect(nombreDelTipo("match")).toBe("Pago");
    expect(nombreDelTipo("otro")).toBe("otro");
  });

  it("sin contraparte, no repite el título del asiento", () => {
    expect(contraparteDelLibro(asiento)).toBe("Proveedor");
    const titulo = "Depósito de efectivo de caja";
    expect(contraparteDelLibro({ glosa: titulo, contraparte: titulo })).toBe(
      "",
    );
    expect(contraparteDelLibro({ glosa: titulo, contraparte: null })).toBe("");
  });

  it("dice qué parte de la lista se ve", () => {
    expect(queSeVe(0, 30)).toBe("1 a 30 de 30");
    expect(queSeVe(1, 1204)).toBe("51 a 100 de 1.204");
    expect(queSeVe(0, 0)).toBe("0");
  });

  it("el Excel del mayor parte con el saldo anterior y cierra con el total", () => {
    const filas = mayorEnExcel({
      cuenta: { codigo: "1", nombre: "Caja" },
      anterior: 10,
      debe: 5,
      haber: 0,
      cierre: 15,
      total: 1,
      sinAsiento: { cuantos: 0, monto: 0 },
      filas: [{ ...asiento, debe: 5, haber: 0, acumulado: 15 }],
    });
    expect(filas[2][4]).toBe(10);
    expect(filas[3].slice(0, 5)).toEqual(["30-12-2026", 12, 5, 0, 15]);
    expect(filas[4]).toEqual(["Total", null, 5, 0, 15]);
  });

  it("el Excel del diario lleva una fila por línea", () => {
    const filas = diarioEnExcel({
      total: 1,
      debe: 5,
      haber: 5,
      asientos: [
        {
          ...asiento,
          lineas: [
            { codigo: "2", cuenta: "Proveedores", debe: 5, haber: 0 },
            { codigo: "1", cuenta: "Banco", debe: 0, haber: 5 },
          ],
        },
      ],
    });
    expect(filas).toHaveLength(4);
    expect(filas[2].slice(1, 6)).toEqual([12, "1", "Banco", 0, 5]);
  });
});
