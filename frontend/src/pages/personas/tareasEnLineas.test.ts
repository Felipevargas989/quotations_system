import { describe, expect, it } from "vitest";
import {
  ANCHO_TAREA,
  aNotas,
  conNota,
  LINEAS_POR_TAREA,
  sinNota,
  TOPE_TAREA,
} from "./tareasEnLineas";

describe("tareasEnLineas (doc 10 §21, 05-12-2026)", () => {
  it("cada tarea: 150 px de ancho, 2 líneas y 48 caracteres", () => {
    expect(ANCHO_TAREA).toBe(150);
    expect(LINEAS_POR_TAREA).toBe(2);
    expect(TOPE_TAREA).toBe(48);
  });
  it("cada línea guardada es una nota; las vacías no cuentan", () => {
    expect(aNotas(" Montar \n\n Lavar")).toEqual([
      { id: 0, texto: "Montar" },
      { id: 1, texto: "Lavar" },
    ]);
    expect(aNotas(null)).toEqual([]);
  });
  it("agregar va al final; quitar saca esa posición; sin nada es null", () => {
    expect(conNota("Montar", " Lavar ")).toBe("Montar\nLavar");
    expect(conNota(null, "Montar")).toBe("Montar");
    expect(sinNota("Montar\nLavar", 0)).toBe("Lavar");
    expect(sinNota("Montar", 0)).toBeNull();
  });
});
