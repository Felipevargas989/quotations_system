import { describe, expect, it, vi } from "vitest";
import { RECEPTOR_VACIO } from "../postventa/facturacion/datosDeLaFactura";
import {
  cuantos,
  emitirEnTanda,
  faltaDe,
  type DatosDeLaFila,
  type ResultadoDeLaFila,
} from "./tanda";

// §9.77 y §9.80: la tanda de «Emitir seleccionadas», la misma para todas las
// fuentes, de a una y detenida en la primera que no sale o queda por
// confirmar.

const datos = (d: Partial<DatosDeLaFila> = {}): DatosDeLaFila => ({
  tipo: "boleta",
  medio: "efectivo",
  correo: "h@correo.cl",
  receptor: RECEPTOR_VACIO,
  ...d,
});

const correr = async (emitirUna: ReturnType<typeof vi.fn>) => {
  const vistos: [string, ResultadoDeLaFila][] = [];
  const r = await emitirEnTanda(
    ["a", "b", "c"].map((id) => ({ id, datos: datos() })),
    emitirUna as never,
    (id, res) => vistos.push([id, res]),
  );
  return { ...r, vistos };
};

describe("la tanda de «Emitir seleccionadas»", () => {
  it("emite todas en orden, de a una, con los datos de cada fila", async () => {
    const emitirUna = vi
      .fn()
      .mockResolvedValueOnce({ como: "emitida", folio: 10 })
      .mockResolvedValueOnce({ como: "emitida", folio: 11 })
      .mockResolvedValueOnce({ como: "emitida", folio: 12 });
    const r = await correr(emitirUna);
    expect(r).toMatchObject({ salieron: 3, detenida: false });
    expect(emitirUna.mock.calls.map((c) => c[0])).toEqual(["a", "b", "c"]);
    expect(emitirUna).toHaveBeenCalledWith("a", datos());
  });

  it("se detiene en la que falla: lo emitido queda y lo que sigue no se manda", async () => {
    const emitirUna = vi
      .fn()
      .mockResolvedValueOnce({ como: "emitida", folio: 10 })
      .mockRejectedValueOnce(new Error("No hay folios"));
    const r = await correr(emitirUna);
    expect(r).toMatchObject({ salieron: 1, detenida: true });
    expect(emitirUna).toHaveBeenCalledTimes(2);
    expect(r.vistos[1]).toEqual([
      "b",
      expect.objectContaining({ como: "error" }),
    ]);
  });

  it("se detiene en la que queda por confirmar", async () => {
    const emitirUna = vi.fn().mockResolvedValueOnce({ como: "por_confirmar" });
    const r = await correr(emitirUna);
    expect(r).toMatchObject({ salieron: 0, detenida: true });
    expect(emitirUna).toHaveBeenCalledTimes(1);
  });

  it("lo que le falta a una fila; la factura pide el RUT y la razón social", () => {
    expect(faltaDe(datos({ medio: "", correo: "" }))).toBe(
      "Falta el medio de pago y el correo",
    );
    expect(faltaDe(datos({ medio: "" }))).toBe("Falta el medio de pago");
    expect(faltaDe(datos({ correo: "malo" }))).toBe("Ese correo no es válido");
    expect(faltaDe(datos())).toBeNull();
    expect(faltaDe(datos({ tipo: "factura" }))).toBe(
      "Falta el RUT y la razón social",
    );
    expect(
      faltaDe(
        datos({
          tipo: "factura",
          receptor: {
            ...RECEPTOR_VACIO,
            rut: "76123456-7",
            razon_social: "Valle del Sol SpA",
          },
        }),
      ),
    ).toBeNull();
  });

  it("cuenta boletas y facturas", () => {
    expect(cuantos(["boleta", "boleta", "factura"])).toBe(
      "2 boletas y 1 factura",
    );
    expect(cuantos(["factura"])).toBe("1 factura");
    expect(cuantos([])).toBe("0 documentos");
  });
});
