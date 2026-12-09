// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import type { DocumentoDeLaLista } from "../../services/documentosTributarios.service";
import { guardarTipos, tiposGuardados } from "./filtrosDeLaLista";
import {
  cuantosPorPestana,
  delOrigen,
  tiposDeFabricaDe,
} from "./origenDeLaLista";

describe("Las pestañas por origen (§9.70)", () => {
  afterEach(() => localStorage.clear());

  it("cada documento va en la suya y todos en Todo", () => {
    expect(delOrigen({ origen: "cabanas" }, "cabanas")).toBe(true);
    expect(delOrigen({ origen: "cabanas" }, "recepcion")).toBe(false);
    expect(delOrigen({ origen: "sin_origen" }, "todo")).toBe(true);
    const docs = [
      { origen: "eventos" },
      { origen: "eventos" },
      { origen: "recepcion" },
      { origen: "sin_origen" },
    ] as DocumentoDeLaLista[];
    expect(cuantosPorPestana(docs)).toEqual({
      eventos: 2,
      cabanas: 0,
      recepcion: 1,
      todo: 4,
    });
  });

  it("Eventos, Cabañas y Recepción parten con todos los tipos; Todo, como antes", () => {
    expect(tiposDeFabricaDe("eventos")).toEqual([]);
    expect(tiposDeFabricaDe("todo")).toEqual(["33", "61", "56"]);
    expect(tiposGuardados("u1", "eventos")).toEqual([]);
    expect(tiposGuardados("u1")).toEqual(["33", "61", "56"]);
  });

  it("lo desmarcado se guarda por pestaña; Todo sigue con la llave de antes", () => {
    guardarTipos("u1", ["33"], "eventos");
    expect(tiposGuardados("u1", "eventos")).toEqual(["33"]);
    expect(tiposGuardados("u1", "cabanas")).toEqual([]);
    localStorage.setItem(
      "eventia_facturacion_tipos:u1",
      JSON.stringify(["39"]),
    );
    expect(tiposGuardados("u1", "todo")).toEqual(["39"]);
  });
});
