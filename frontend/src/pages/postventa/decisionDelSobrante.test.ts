import { describe, expect, it } from "vitest";
import { decisionDe } from "./decisionDelSobrante";

// La varita y lo que sobra (caso 353, doc 14).
describe("decisionDe", () => {
  const base = {
    destino: "reembolso" as const,
    devuelto: false,
    fecha: "2026-02-25",
    medio: "Transferencia",
  };

  it("se devuelve, todavía no: el reembolso queda pendiente", () => {
    expect(decisionDe(37350, base)).toEqual({
      monto: 37350,
      destino: "reembolso",
    });
  });

  it("ya se le devolvió: va con la fecha y el medio", () => {
    expect(decisionDe(37350, { ...base, devuelto: true })).toEqual({
      monto: 37350,
      destino: "reembolso",
      devuelto: { fecha: "2026-02-25", medio: "Transferencia" },
    });
  });

  it("ya se le devolvió sin fecha: falta algo", () => {
    expect(decisionDe(37350, { ...base, devuelto: true, fecha: "" })).toBe(
      null,
    );
  });

  it("se cobró un adicional: sin reembolso", () => {
    expect(decisionDe(37350, { ...base, destino: "adicional" })).toEqual({
      monto: 37350,
      destino: "adicional",
    });
  });
});
