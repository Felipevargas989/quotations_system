import { describe, expect, it } from "vitest";
import { mismoRequisito } from "./mismoRequisito";

describe("el mismo requisito con otras palabras (decisión 151)", () => {
  it("la 1532886-7: el OS10 de la lista y el de la validación son uno", () => {
    expect(
      mismoRequisito(
        "Registro de empresa de guardias o guardias de seguridad ante OS10 de Carabineros",
        "Registro de empresa de guardias o de guardias de seguridad ante OS10 de Carabineros de Chile, vigente",
      ),
    ).toBe(true);
  });

  it("formularios con otro número no son el mismo", () => {
    expect(mismoRequisito("Formulario N°1", "Formulario N°2")).toBe(false);
    expect(
      mismoRequisito(
        "Formulario N°3 Experiencia del oferente",
        "Formulario N°4 Calidad de la oferta",
      ),
    ).toBe(false);
  });

  it("documentos distintos no se juntan", () => {
    expect(
      mismoRequisito("Patente municipal vigente", "Certificado de vigencia"),
    ).toBe(false);
    expect(mismoRequisito("", "Patente")).toBe(false);
  });
});
