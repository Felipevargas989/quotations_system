import { describe, expect, it } from "vitest";
import {
  aPantalla,
  desdePantalla,
  partirLinea,
  tareasLimpias,
  TOPE_TAREA,
  aNotas,
  conNota,
  sinNota,
} from "./tareasEnLineas";

describe("tareasEnLineas (doc 10 §21, 05-12-2026)", () => {
  it("el tope de las casillas AM y PM es 22", () => {
    expect(TOPE_TAREA).toBe(22);
  });
  it("cada línea lleva su punto en pantalla y se guarda sin él", () => {
    expect(aPantalla("Montar\nLavar")).toBe("• Montar\n• Lavar");
    expect(desdePantalla("• Montar\n• Lavar")).toBe("Montar\nLavar");
  });
  it("parte por palabras; a la mitad solo una palabra más larga que el tope", () => {
    expect(partirLinea("uno dos tres cuatro", 8)).toEqual([
      "uno dos",
      "tres",
      "cuatro",
    ]);
    expect(partirLinea("abcdefghij", 4)).toEqual(["abcd", "efgh", "ij"]);
  });
  it("lo que se guarda: sin líneas vacías ni espacios de más; vacío es null", () => {
    expect(tareasLimpias(" Montar \n\n  Lavar ")).toBe("Montar\nLavar");
    expect(tareasLimpias(" \n ")).toBeNull();
  });
  it("Notas del día: cada línea es una nota; agregar al final, quitar por posición", () => {
    expect(aNotas(" Sacar \n\n Bus")).toEqual([
      { id: 0, texto: "Sacar" },
      { id: 1, texto: "Bus" },
    ]);
    expect(conNota("Sacar", " Bus ")).toBe("Sacar\nBus");
    expect(sinNota("Sacar", 0)).toBeNull();
  });
});
