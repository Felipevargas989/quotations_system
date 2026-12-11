// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import {
  TIPOS_DE_FABRICA,
  filtrosDeHoy,
  guardarTipos,
  tiposGuardados,
} from "./filtrosDeLaLista";

// §9.68 (09-12): los tipos marcados se recuerdan por usuario.
describe("los tipos del filtro de Facturación", () => {
  afterEach(() => localStorage.clear());

  it("de fábrica: facturas, NC y ND", () => {
    expect(tiposGuardados("u-felipe")).toEqual(["33", "61", "56", "nv"]);
    expect(filtrosDeHoy().tipos).toEqual(TIPOS_DE_FABRICA);
  });

  it("lo que marca cada usuario vuelve, y no pasa a otro", () => {
    guardarTipos("u-felipe", ["33", "39"]);
    expect(tiposGuardados("u-felipe")).toEqual(["33", "39"]);
    expect(tiposGuardados("u-camila")).toEqual(["33", "61", "56", "nv"]);
  });

  it("«todos» (nada marcado) también se recuerda", () => {
    guardarTipos("u-felipe", []);
    expect(tiposGuardados("u-felipe")).toEqual([]);
  });

  it("un valor roto vuelve a lo de fábrica", () => {
    localStorage.setItem("eventia_facturacion_tipos:u-felipe", "{roto");
    expect(tiposGuardados("u-felipe")).toEqual(["33", "61", "56", "nv"]);
  });

  it("§9.84: lo guardado antes de las notas de venta recibe «nv» una sola vez, en cada pestaña", () => {
    // Guardado por la versión de antes (sin la marca).
    localStorage.setItem(
      "eventia_facturacion_tipos:eventos:u-felipe",
      JSON.stringify(["33", "61", "56"]),
    );
    localStorage.setItem(
      "eventia_facturacion_tipos:recepcion:u-felipe",
      JSON.stringify(["39"]),
    );
    expect(tiposGuardados("u-felipe", "eventos")).toEqual([
      "33",
      "61",
      "56",
      "nv",
    ]);
    expect(tiposGuardados("u-felipe", "recepcion")).toEqual(["39", "nv"]);
    // Si después la desmarca a propósito, se respeta.
    guardarTipos("u-felipe", ["33", "61", "56"], "eventos");
    expect(tiposGuardados("u-felipe", "eventos")).toEqual(["33", "61", "56"]);
  });

  it("§9.84: «todos» (vacío) no se toca: ya muestra las notas de venta", () => {
    localStorage.setItem("eventia_facturacion_tipos:cabanas:u-felipe", "[]");
    expect(tiposGuardados("u-felipe", "cabanas")).toEqual([]);
  });
});
