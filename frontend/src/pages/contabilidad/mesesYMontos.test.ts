import { describe, expect, it } from "vitest";
import {
  enMillones,
  estadoDelMes,
  porGrupo,
  porNombre,
  rotuloDeMes,
} from "./mesesYMontos";

const linea = (nombre: string, mes: string, monto: number) => ({
  nombre,
  mes,
  monto,
  proyectado: false,
});

describe("los meses y montos de Contabilidad", () => {
  it("nombra el mes y dice si es real, en curso o forecast", () => {
    expect(rotuloDeMes("2026-12")).toBe("Dic 26");
    expect(estadoDelMes("2026-11", "2026-12")).toBe("real");
    expect(estadoDelMes("2026-12", "2026-12")).toBe("en curso");
    expect(estadoDelMes("2026-12", "2027-01", ["2026-12"])).toBe("por cerrar");
    expect(estadoDelMes("2027-01", "2026-12")).toBe("forecast");
  });

  it("el signo menos va antes del peso", () => {
    expect(enMillones(-470_800_000)).toBe("-$470,8 M");
    expect(enMillones(2_549_496)).toBe("$2,5 M");
    expect(enMillones(-10)).toBe("$0,0 M");
  });

  it("junta por nombre y, en el balance, acumula con su signo", () => {
    const lineas = [
      linea("Gasco", "2026-01", -100),
      linea("Gasco", "2026-02", 40),
      linea("Ecoil", "2026-02", -10),
    ];
    const meses = ["2026-01", "2026-02"];
    expect(porNombre(lineas, meses)).toEqual([
      { nombre: "Gasco", valores: [-100, 40] },
      { nombre: "Ecoil", valores: [0, -10] },
    ]);
    expect(porNombre(lineas, meses, { acumulado: true, signo: -1 })).toEqual([
      { nombre: "Gasco", valores: [100, 60] },
      { nombre: "Ecoil", valores: [0, 10] },
    ]);
  });

  it("los que no caben van juntos en «Otros», sin perder plata", () => {
    const lineas = Array.from({ length: 30 }, (_, i) =>
      linea(`P${i}`, "2026-01", i + 1),
    );
    const filas = porNombre(lineas, ["2026-01"]);
    expect(filas).toHaveLength(26);
    expect(filas[25].nombre).toBe("Otros 5");
    expect(filas.reduce((s, f) => s + f.valores[0], 0)).toBe(465);
  });

  it("las cabañas van dentro de su tipo, por número, y lo sin asignar al final", () => {
    const de = (dentro: string | undefined, nombre: string, monto: number) => ({
      ...linea(nombre, "2026-12", monto),
      dentro,
    });
    const grupos = porGrupo(
      [
        de(undefined, "Sin cabaña", 9),
        de("Cabañas para 6", "Cabaña 10", 50),
        de("Cabañas para 6", "Cabaña 9", 1),
        de("Cabañas para 6", "Sin número", 99),
        de("Cabañas para 2", "Cabaña 4", 2),
      ],
      ["2026-12"],
    );
    expect(
      grupos.map((g) => [g.nombre, g.valores[0], g.filas.map((f) => f.nombre)]),
    ).toEqual([
      ["Cabañas para 2", 2, ["Cabaña 4"]],
      ["Cabañas para 6", 150, ["Cabaña 9", "Cabaña 10", "Sin número"]],
      ["Sin cabaña", 9, []],
    ]);
  });

  it("lo que no tiene cargo va al final aunque pese más", () => {
    const filas = porNombre(
      [
        linea("Sin cargo", "2026-01", -900),
        linea("Garzón", "2026-01", -10),
        linea("Cocina", "2026-01", -20),
      ],
      ["2026-01"],
    );
    expect(filas.map((f) => f.nombre)).toEqual([
      "Cocina",
      "Garzón",
      "Sin cargo",
    ]);
  });
});
