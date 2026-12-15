import { describe, expect, it } from "vitest";
import { CASO, TEXTUM_L1, VALLE } from "./comparacionDePrueba";
import {
  conLineas,
  faltanDeMercadoPublico,
  lineasEnOrden,
  montoDe,
  nombreCorto,
} from "./lineasDeLaComparacion";

// LA COMPARACIÓN, LÍNEA POR LÍNEA (decisión 125, 11-11): lo que la pantalla
// saca de lo que guardó el motor. El caso es la 5040-14-LE26.

describe("Las líneas de la comparación", () => {
  it("la línea en que compites va primero, y cada oferente con su nombre corto", () => {
    expect(lineasEnOrden(CASO).map((l) => l.nombre)).toEqual([
      "Línea 1 · Alimentación",
      "Línea 2 · Técnica",
    ]);
    expect(nombreCorto(TEXTUM_L1)).toBe("TEXTUM");
    // Una comparación de antes no trae el nombre corto.
    expect(nombreCorto({ ...VALLE, corto: undefined })).toBe(
      "Valle del Sol Quillon SPA",
    );
  });

  it("el monto de un precio escrito", () => {
    expect(montoDe("$16.855.993 IVA incluido")).toBe(16855993);
    expect(montoDe("$ 2.737.000 neto")).toBe(2737000);
    expect(montoDe("$950")).toBe(950);
    expect(montoDe("no se ve")).toBeNull();
  });

  it("si responde un motor de antes, sin líneas, arma una sola con lo que trae: la pestaña no se cae", () => {
    const deAntes = {
      ...CASO,
      lineas: undefined,
      lectura: undefined,
    } as unknown as typeof CASO;
    const r = conLineas(deAntes);
    expect(r.lineas).toHaveLength(1);
    expect(r.lineas[0]).toMatchObject({
      nombre: "",
      compites: true,
      ganador_probable: "TEXTUM BURGOS Y ORTIZ LIMITADA",
      si_aceptan_todo: "TEXTUM BURGOS Y ORTIZ LIMITADA",
      a_la_letra: "Valle del Sol Quillon SPA",
    });
    expect(r.lineas[0].oferentes).toBe(CASO.oferentes);
    // Con líneas, pasa igual; sin oferentes, ninguna línea.
    expect(conLineas(CASO)).toBe(CASO);
    expect(
      conLineas({ ...deAntes, oferentes: [] } as unknown as typeof CASO).lineas,
    ).toEqual([]);
  });
});

describe("Lo que Mercado Público no entregó (decisión 163)", () => {
  it("cuenta solo lo de los demás que Mercado Público no entregó; los comprimidos no", () => {
    // En el caso solo faltan dos .rar de BPM: no se traen a propósito.
    expect(faltanDeMercadoPublico(CASO.lectura)).toEqual({ faltan: 0, de: 42 });
    const [tuya, , bpm] = CASO.lectura ?? [];
    expect(
      faltanDeMercadoPublico([
        {
          ...tuya,
          sin_traer: [
            { nombre: "x.pdf", motivo: "Mercado Público no lo entregó" },
          ],
        },
        {
          ...bpm,
          sin_traer: [
            ...bpm.sin_traer,
            { nombre: "Patente.pdf", motivo: "Mercado Público no lo entregó" },
          ],
        },
        {
          oferta: 5,
          nombre: "Hacienda del Sol",
          es_tuya: false,
          leidos: 0,
          total: 0,
          sin_leer: [],
          sin_traer: [
            {
              nombre: "Anexos administrativos",
              motivo: "Mercado Público no entregó la lista",
            },
          ],
        },
      ]),
    ).toEqual({ faltan: 2, de: 17 });
    // Una comparación de antes no trae `lectura`.
    expect(faltanDeMercadoPublico(undefined)).toEqual({ faltan: 0, de: 0 });
  });
});
