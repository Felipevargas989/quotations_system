import { describe, expect, it } from "vitest";
import type { DocumentoDeLaLista } from "../../services/documentosTributarios.service";
import { filtrosDeHoy } from "./filtrosDeLaLista";
import { deOtroMesEnLaLista, mesDe } from "./historiaDeLaLista";

// §9.68 (09-12): la 481 de Santo Tomás. En noviembre, la NC 116 anula la
// factura 377, del 30-10, y la factura 386 la reemplaza.
const doc = (
  id: number,
  tipo: number,
  fecha: string,
  modifica_id: number | null = null,
) => ({ id, tipo, fecha_emision: fecha, modifica_id }) as DocumentoDeLaLista;
const F377 = doc(10, 33, "2026-10-30");
const NC116 = doc(26, 61, "2026-11-08", 10);
const F386 = doc(28, 33, "2026-11-08");
const BOLETA_DE_OCTUBRE = doc(5, 39, "2026-10-12");
const NC_DE_LA_BOLETA = doc(6, 61, "2026-11-02", 5);

describe("la historia de cada documento (§9.68)", () => {
  it("la NC de noviembre trae su factura de octubre", () => {
    const docs = [NC116, F386];
    expect([...deOtroMesEnLaLista(docs, docs, [F377], filtrosDeHoy())]).toEqual(
      [10],
    );
  });

  it("solo lo de la cadena de algo que se ve", () => {
    // Con la búsqueda, se ve solo la 386: la 377 no tiene que ver con ella.
    expect([
      ...deOtroMesEnLaLista([F386], [NC116, F386], [F377], filtrosDeHoy()),
    ]).toEqual([]);
  });

  it("de los tipos marcados: sin facturas, no trae la factura", () => {
    const f = { ...filtrosDeHoy(), tipos: ["61" as const] };
    expect([...deOtroMesEnLaLista([NC116], [NC116], [F377], f)]).toEqual([]);
  });

  it("con nada marcado van todos, también la boleta de una NC", () => {
    const f = { ...filtrosDeHoy(), tipos: [] };
    expect([
      ...deOtroMesEnLaLista(
        [NC_DE_LA_BOLETA],
        [NC_DE_LA_BOLETA],
        [BOLETA_DE_OCTUBRE],
        f,
      ),
    ]).toEqual([5]);
  });

  it("el chip dice el mes, y el año si es otro", () => {
    expect(mesDe("2026-10-30", "2026-11-01")).toBe("octubre");
    expect(mesDe("2025-12-30", "2026-01-01")).toBe("diciembre 2025");
    expect(mesDe(null, "2026-11-01")).toBeNull();
  });

  it("si las fechas cortan el mes, el chip dice el día", () => {
    expect(mesDe("2026-11-04", "2026-11-05", "2026-11-05")).toBe("04-11");
    expect(mesDe("2026-10-30", "2026-11-05", "2026-11-30")).toBe("octubre");
  });
});
