import { describe, expect, it } from "vitest";
import {
  casillasDelMes,
  estadoPorDia,
  mesVecino,
  rangoDeMeses,
} from "./mesDeTurnos";
import type { EstadoDelTurno } from "../../services/turnos.service";

const turno = (dia: string, estado: EstadoDelTurno) => ({
  turno: 1,
  firma: "",
  dia,
  entrada: null,
  salida: null,
  monto: null,
  cargo: null,
  estado,
});

describe("el calendario del link", () => {
  it("la semana parte el lunes", () => {
    // El 1 de diciembre de 2026 es martes; el 1 de noviembre, domingo.
    expect(casillasDelMes("2026-12").slice(0, 2)).toEqual([null, "2026-12-01"]);
    expect(casillasDelMes("2026-11").indexOf("2026-11-01")).toBe(6);
    expect(casillasDelMes("2027-02").filter(Boolean)).toHaveLength(28);
    expect(casillasDelMes("2028-02").filter(Boolean)).toHaveLength(29);
  });

  it("cambia de mes cruzando el año", () => {
    expect(mesVecino("2026-12", 1)).toBe("2027-01");
    expect(mesVecino("2027-01", -1)).toBe("2026-12");
    expect(rangoDeMeses(["2026-08-07", "2027-01-02"], "2026-12-13")).toEqual({
      primero: "2026-08",
      ultimo: "2027-01",
    });
    expect(rangoDeMeses([], "2026-12-13").primero).toBe("2026-12");
  });

  it("cada día con su estado; con dos turnos manda lo que falta", () => {
    const d = estadoPorDia({
      trabajados: ["2026-12-06"],
      turnos: [
        turno("2026-12-14", "si"),
        turno("2026-12-15", "no"),
        turno("2026-12-16", "si"),
        turno("2026-12-16", "pendiente"),
        turno("2026-12-17", "pendiente"),
        turno("2026-12-17", "no"),
      ],
    });
    expect([...d]).toEqual([
      ["2026-12-06", "trabajado"],
      ["2026-12-14", "confirmado"],
      ["2026-12-15", "no"],
      ["2026-12-16", "pendiente"],
      ["2026-12-17", "pendiente"],
    ]);
  });
});
