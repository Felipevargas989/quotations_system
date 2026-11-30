import { describe, expect, it } from "vitest";
import type { EventoOperativo } from "../../../services/operativo.service";
import {
  diasCargados,
  eventosDelRango,
  rangoDe,
  rotuloDelRango,
} from "./rangoOperativo";

const ev = (numero: number, desde: string, hasta = desde): EventoOperativo => ({
  id: String(numero),
  numero,
  cliente: null,
  desde,
  hasta,
  personas: 10,
  gente: { estado: "sin_gente", puestos: 0, vacias: 0, porConfirmar: 0 },
  proveedores: [],
  sinProveedor: [],
  cuotasVencidas: 0,
  sinAbono: false,
});

describe("rangoDe", () => {
  // Lunes 30-11-2026, el día de la maqueta.
  const hoy = "2026-11-30";
  it("todos parten mañana", () => {
    expect(rangoDe("manana", hoy)).toEqual({
      desde: "2026-12-01",
      hasta: "2026-12-01",
    });
    expect(rangoDe("7", hoy).hasta).toBe("2026-12-07");
    expect(rangoDe("15", hoy).hasta).toBe("2026-12-15");
  });
  it("esta semana llega al domingo; un domingo, al siguiente", () => {
    expect(rangoDe("semana", hoy).hasta).toBe("2026-12-06");
    expect(rangoDe("semana", "2026-12-05").hasta).toBe("2026-12-06");
    expect(rangoDe("semana", "2026-12-06").hasta).toBe("2026-12-13");
  });
});

describe("eventosDelRango y diasCargados", () => {
  const eventos = [
    ev(712, "2026-11-22", "2026-12-04"),
    ev(621, "2026-12-04", "2026-12-05"),
    ev(498, "2026-12-04"),
    ev(407, "2026-12-13"),
  ];
  it("un evento de varios días cuenta si algún día cae adentro", () => {
    const r = eventosDelRango(eventos, {
      desde: "2026-12-01",
      hasta: "2026-12-07",
    });
    expect(r.map((e) => e.numero)).toEqual([712, 621, 498]);
  });
  it("avisa el día con tres eventos o más", () => {
    const r = diasCargados(eventos, {
      desde: "2026-12-01",
      hasta: "2026-12-15",
    });
    expect(r.map((d) => d.dia)).toEqual(["2026-12-04"]);
    expect(r[0].eventos).toHaveLength(3);
  });
});

describe("rotuloDelRango", () => {
  it("dentro del mes y cruzando meses", () => {
    expect(rotuloDelRango({ desde: "2026-12-01", hasta: "2026-12-15" })).toBe(
      "1 al 15 dic",
    );
    expect(rotuloDelRango({ desde: "2026-11-29", hasta: "2026-12-05" })).toBe(
      "29 nov al 5 dic",
    );
  });
});
