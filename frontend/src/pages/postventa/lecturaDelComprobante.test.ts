import { describe, expect, it } from "vitest";
import type { CamposDelRegistro } from "./FormularioDeRegistro";
import { mezclarLectura, type CampoLeido } from "./lecturaDelComprobante";

// BELIA LEE EL COMPROBANTE (doc 20 §27, 10-12-2026).
const base: CamposDelRegistro = {
  monto: 0,
  fecha: "2026-12-10",
  medio: "Transferencia",
  notas: "",
  archivo: null,
};
const nada = new Set<CampoLeido>();

describe("mezclarLectura", () => {
  it("llena monto, fecha y medio y los marca", () => {
    const r = mezclarLectura(
      base,
      {
        propuesta: { monto: 1376000, fecha: "2026-12-01", medio: "Cheque" },
        avisos: [],
      },
      nada,
      2000000,
    );
    expect(r.campos).toEqual({
      ...base,
      monto: 1376000,
      fecha: "2026-12-01",
      medio: "Cheque",
    });
    expect(r.propuestos).toEqual(["monto", "fecha", "medio"]);
    expect(r.superaElSaldo).toBe(false);
  });

  it("no pisa lo escrito a mano", () => {
    const r = mezclarLectura(
      { ...base, monto: 500000 },
      {
        propuesta: { monto: 1376000, fecha: "2026-12-01", medio: null },
        avisos: [],
      },
      new Set<CampoLeido>(["monto"]),
      2000000,
    );
    expect(r.campos.monto).toBe(500000);
    expect(r.campos.fecha).toBe("2026-12-01");
    expect(r.propuestos).toEqual(["fecha"]);
  });

  it("si supera el saldo, avisa y no lo recorta", () => {
    const r = mezclarLectura(
      base,
      { propuesta: { monto: 300000, fecha: null, medio: null }, avisos: [] },
      nada,
      122700,
    );
    expect(r.campos.monto).toBe(300000);
    expect(r.superaElSaldo).toBe(true);
  });

  it("sin propuesta (no es comprobante), no cambia nada", () => {
    const r = mezclarLectura(
      base,
      { propuesta: null, avisos: ["no parece un comprobante"] },
      nada,
      100,
    );
    expect(r.campos).toBe(base);
    expect(r.propuestos).toEqual([]);
  });
});
