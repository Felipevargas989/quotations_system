// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { guardarTipos, tiposGuardados } from "./filtrosDeLaLista";
import { delOrigen, tiposDeFabricaDe } from "./origenDeLaLista";

describe("Las pestañas por origen (§9.70)", () => {
  afterEach(() => localStorage.clear());

  it("cada documento va en la suya y todos en Todo", () => {
    expect(delOrigen({ origen: "cabanas" }, "cabanas")).toBe(true);
    expect(delOrigen({ origen: "cabanas" }, "recepcion")).toBe(false);
    expect(delOrigen({ origen: "sin_origen" }, "todo")).toBe(true);
  });

  it("Eventos, Cabañas y Recepción parten con todos los tipos; Todo, como antes", () => {
    expect(tiposDeFabricaDe("eventos")).toEqual([]);
    expect(tiposDeFabricaDe("todo")).toEqual(["33", "61", "56", "nv"]);
    expect(tiposGuardados("u1", "eventos")).toEqual([]);
    expect(tiposGuardados("u1")).toEqual(["33", "61", "56", "nv"]);
  });

  it("lo desmarcado se guarda por pestaña; Todo sigue con la llave de antes", () => {
    guardarTipos("u1", ["33"], "eventos");
    expect(tiposGuardados("u1", "eventos")).toEqual(["33"]);
    expect(tiposGuardados("u1", "cabanas")).toEqual([]);
    localStorage.setItem(
      "eventia_facturacion_tipos:u1",
      JSON.stringify(["39"]),
    );
    // §9.84: lo guardado por la versión de antes recibe «nv» una vez.
    expect(tiposGuardados("u1", "todo")).toEqual(["39", "nv"]);
  });
});
