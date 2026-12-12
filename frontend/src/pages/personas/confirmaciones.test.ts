import { describe, expect, it } from "vitest";
import type { PersonaConTurnos } from "../../services/turnos.service";
import {
  detalleDe,
  estadoDePersona,
  jornadasQueNoPueden,
  resumenDeConfirmaciones,
} from "./confirmaciones";

const persona = (
  estados: ("si" | "no" | "pendiente")[],
  enlace: Partial<NonNullable<PersonaConTurnos["enlace"]>> | null = {},
): PersonaConTurnos => ({
  person_id: 1,
  nombre: "Matías",
  bloqueada: false,
  tiene_telefono: true,
  cargos: ["Garzón"],
  turnos: estados.map((estado, i) => ({
    id: i,
    day: `2026-12-${14 + i}`,
    starts_at: "09:00",
    ends_at: "19:00",
    amount: 40000,
    evento: null,
    estado,
  })),
  enlace: enlace && {
    url: "u",
    whatsapp: "w",
    enviado_en: null,
    abierto_en: null,
    ...enlace,
  },
});

describe("en qué está cada persona con su link", () => {
  it("del link sin preparar a todo confirmado", () => {
    expect(estadoDePersona(persona(["pendiente"], null))).toBe("sin_link");
    expect(estadoDePersona(persona(["pendiente"]))).toBe("sin_enviar");
    expect(estadoDePersona(persona(["pendiente"], { enviado_en: "x" }))).toBe(
      "sin_abrir",
    );
    expect(
      estadoDePersona(persona(["si", "pendiente"], { abierto_en: "x" })),
    ).toBe("abrio");
    expect(estadoDePersona(persona(["si", "si"], null))).toBe("confirmo");
  });

  it("un «no puede» manda sobre lo demás, y el detalle dice qué día", () => {
    const p = persona(["si", "no", "pendiente"], { abierto_en: "x" });
    expect(estadoDePersona(p)).toBe("no_puede");
    expect(detalleDe(p)).toBe("No puede: mar 15 · Falta 1");
  });

  it("el resumen de Planificación y las casillas en rojo", () => {
    const ps = [persona(["si", "no", "pendiente"]), persona(["si"])];
    expect(resumenDeConfirmaciones(ps)).toEqual({
      porConfirmar: 1,
      noPueden: 1,
    });
    expect([...jornadasQueNoPueden(ps)]).toEqual([1]);
  });
});
