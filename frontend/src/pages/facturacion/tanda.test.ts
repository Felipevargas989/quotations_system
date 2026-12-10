import { describe, expect, it, vi } from "vitest";
import { emitirEnTanda, faltaDe, type ResultadoDeLaFila } from "./tanda";

// §9.77: la tanda de boletas de Cabañas, de a una, detenida en la primera
// que no sale o queda por confirmar.

const fila = (id: string) => ({
  reserva_id: id,
  datos: { medio: "efectivo" as const, correo: "h@correo.cl" },
});

const correr = async (boletear: ReturnType<typeof vi.fn>) => {
  const vistos: [string, ResultadoDeLaFila][] = [];
  const r = await emitirEnTanda(
    [fila("a"), fila("b"), fila("c")],
    boletear as never,
    (id, res) => vistos.push([id, res]),
  );
  return { ...r, vistos };
};

describe("la tanda de boletas de Cabañas", () => {
  it("emite todas en orden, de a una, con el medio y el correo de cada fila", async () => {
    const boletear = vi
      .fn()
      .mockResolvedValueOnce({
        boleta: { id: 1, folio: 10, estado: "emitido" },
      })
      .mockResolvedValueOnce({
        boleta: { id: 2, folio: 11, estado: "emitido" },
      })
      .mockResolvedValueOnce({
        boleta: { id: 3, folio: 12, estado: "emitido" },
      });
    const r = await correr(boletear);
    expect(r).toMatchObject({ salieron: 3, detenida: false });
    expect(boletear.mock.calls.map((c) => c[0])).toEqual(["a", "b", "c"]);
    expect(boletear).toHaveBeenCalledWith("a", {
      correo: "h@correo.cl",
      medio_de_pago: "efectivo",
      tipo: "boleta",
    });
    expect(r.vistos[2]).toEqual([
      "c",
      { como: "emitida", folio: 12, aviso: undefined },
    ]);
  });

  it("la fila que falla detiene la tanda: lo emitido queda y lo que sigue no se manda", async () => {
    const boletear = vi
      .fn()
      .mockResolvedValueOnce({
        boleta: { id: 1, folio: 10, estado: "emitido" },
      })
      .mockRejectedValueOnce(
        new Error("Esta reserva ya tiene una boleta en camino"),
      );
    const r = await correr(boletear);
    expect(r).toMatchObject({ salieron: 1, detenida: true });
    expect(boletear).toHaveBeenCalledTimes(2);
    expect(r.vistos.map(([id, x]) => [id, x.como])).toEqual([
      ["a", "emitida"],
      ["b", "error"],
    ]);
  });

  it("el corte a la mitad (queda por confirmar) también la detiene, sin reintentar", async () => {
    const boletear = vi
      .fn()
      .mockResolvedValueOnce({
        boleta: { id: 1, folio: null, estado: "por_confirmar" },
      });
    const r = await correr(boletear);
    expect(r).toMatchObject({ salieron: 0, detenida: true });
    expect(boletear).toHaveBeenCalledTimes(1);
    expect(r.vistos).toEqual([["a", { como: "por_confirmar" }]]);
  });

  it("recepción: cada una queda solicitada", async () => {
    const boletear = vi.fn().mockResolvedValue({ solicitud: { id: 9 } });
    const r = await correr(boletear);
    expect(r.vistos.map(([, x]) => x.como)).toEqual([
      "solicitada",
      "solicitada",
      "solicitada",
    ]);
  });

  it("dice qué le falta a una fila", () => {
    expect(faltaDe({ medio: "", correo: "" })).toBe(
      "Falta el medio de pago y el correo",
    );
    expect(faltaDe({ medio: "debito", correo: "" })).toBe("Falta el correo");
    expect(faltaDe({ medio: "debito", correo: "no-es" })).toBe(
      "Ese correo no es válido",
    );
    expect(faltaDe({ medio: "", correo: "h@c.cl" })).toBe(
      "Falta el medio de pago",
    );
    expect(faltaDe({ medio: "debito", correo: " h@c.cl " })).toBeNull();
  });
});
