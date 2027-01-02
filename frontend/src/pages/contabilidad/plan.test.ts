import { describe, expect, it } from "vitest";
import type { CuentaDelPlan } from "../../services/contabilidad.service";
import { filasDelPlan, otroNombre, ramaDe } from "./plan";

const c = (codigo: string, nombre: string, enEventia: string | null = null) =>
  ({
    codigo,
    nombre,
    nivel: codigo.split(".").length,
    clasificacion: null,
    puente: false,
    enEventia,
  }) as CuentaDelPlan;
const plan = [
  c("1", "Activo"),
  c("1.01", "Caja"),
  c("1.01.01", "Caja"),
  c("1.01.01.01", "Caja", "Caja (efectivo)"),
  c("4", "Ingreso"),
  c("4.01", "Ingresos de la Explotacion"),
  c("4.01.01", "Ingresos de la Explotacion"),
  c("4.01.01.02", "Ingresos por Hospedaje (ALOHA)", "Hospedaje"),
];
const codigos = (abiertas: string[], busca = "") =>
  filasDelPlan(plan, new Set(abiertas), busca).map((x) => x.codigo);

describe("el plan de cuentas", () => {
  it("sabe de quién cuelga cada cuenta", () => {
    expect(ramaDe("1.01.01.01")).toEqual(["1", "1.01", "1.01.01"]);
    expect(ramaDe("1")).toEqual([]);
  });

  it("muestra lo que cuelga de algo abierto, y cerrar arriba cierra todo", () => {
    expect(codigos([])).toEqual(["1", "4"]);
    expect(codigos(["1"])).toEqual(["1", "1.01", "4"]);
    expect(codigos(["1.01"])).toEqual(["1", "4"]);
  });

  it("al buscar trae la cuenta con lo que tiene arriba", () => {
    const hospedaje = ["4", "4.01", "4.01.01", "4.01.01.02"];
    expect(codigos([], "hospedaje")).toEqual(hospedaje);
    expect(codigos([], "4.01.01.02")).toEqual(hospedaje);
    expect(codigos([], "explotación")).toEqual(["4", "4.01", "4.01.01"]);
    expect(codigos([], "nada de eso")).toEqual([]);
  });

  it("repite el nombre de Eventia solo si es otro", () => {
    expect(otroNombre(c("1", "Proveedores", "proveedores"))).toBe("");
    expect(otroNombre(plan[7])).toBe("Hospedaje");
  });
});
