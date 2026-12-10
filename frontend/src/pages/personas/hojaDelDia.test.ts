import { describe, expect, it } from "vitest";
import { nombreCorto } from "./hojaDelDia";

describe("nombreCorto — un nombre y un apellido (29-11-2026)", () => {
  it("nombre y dos apellidos → nombre y primer apellido", () => {
    expect(nombreCorto("Hernan Vargas Carreño")).toBe("Hernan Vargas");
    expect(nombreCorto("Felipe Vargas Droguett")).toBe("Felipe Vargas");
  });
  it("dos nombres y dos apellidos → primer nombre y primer apellido", () => {
    expect(nombreCorto("Ana Luisa Fuentes Pérez")).toBe("Ana Fuentes");
  });
  it("dos palabras o menos quedan igual", () => {
    expect(nombreCorto("Matias Zapata")).toBe("Matias Zapata");
    expect(nombreCorto("Axel")).toBe("Axel");
  });
});
