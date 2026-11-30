import { describe, expect, it } from "vitest";
import { cargoCorto, nombreCorto } from "./hojaDelDia";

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

describe("cargoCorto — el cargo abreviado (29-11-2026)", () => {
  it("los de siempre", () => {
    expect(cargoCorto("Administrador")).toBe("Adm.");
    expect(cargoCorto("Personal aseo")).toBe("Aseo");
    expect(cargoCorto("Mantención")).toBe("Mant.");
    expect(cargoCorto("Recepción")).toBe("Recep.");
  });
  it("los cortos quedan igual", () => {
    expect(cargoCorto("Cocina")).toBe("Cocina");
    expect(cargoCorto("Garzón")).toBe("Garzón");
    expect(cargoCorto("Guardia")).toBe("Guardia");
  });
  it("uno nuevo y largo: 4 letras con punto", () => {
    expect(cargoCorto("Bartender")).toBe("Bart.");
  });
});
