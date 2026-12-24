// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import type { Mensaje } from "../../services/conversaciones.service";
import { guardarBorrador, leerBorrador } from "./borradores";
import {
  comoSeVe,
  conNotas,
  cuandoCorto,
  cuandoVuelve,
  diaEnPalabras,
  enChile,
  esperaRespuesta,
  horasParaResponder,
  iniciales,
  insertarRespuesta,
  notasALaVista,
  loQueSigueALaBarra,
  opcionesParaPosponer,
  pasaLas24Horas,
  porDia,
  postergacion,
  quienEscribio,
} from "./conversaciones";

// 21-12-2026, 01:30 en Chile (04:30 UTC): el día se cuenta en Chile.
const AHORA = new Date("2026-12-21T04:30:00Z");
const mensaje = (m: Partial<Mensaje>): Mensaje => ({
  id: 1,
  sentido: "entra",
  autor: "cliente",
  autor_nombre: null,
  texto: "Hola",
  adjuntos: [],
  estado: "recibido",
  error: null,
  enviado_en: "2026-12-21T04:00:00Z",
  ...m,
});

describe("la bandeja", () => {
  it("cuenta los días en hora de Chile", () => {
    expect(diaEnPalabras("2026-12-21T03:10:00Z", AHORA)).toBe("Hoy");
    expect(diaEnPalabras("2026-12-21T02:50:00Z", AHORA)).toBe("Ayer");
    expect(cuandoCorto("2026-12-21T04:05:00Z", AHORA)).toBe("01:05");
    expect(cuandoCorto(null, AHORA)).toBe("");
  });

  it("las 24 horas de Meta corren desde el último mensaje del cliente", () => {
    const hace = (h: number) =>
      new Date(AHORA.getTime() - h * 3_600_000).toISOString();
    expect(horasParaResponder(hace(1), AHORA.getTime())).toBe(23);
    expect(horasParaResponder(hace(23.5), AHORA.getTime())).toBe(1);
    expect(horasParaResponder(hace(24), AHORA.getTime())).toBe(0);
    expect(horasParaResponder(null, AHORA.getTime())).toBe(0);
  });

  it("dice quién escribió y separa por día", () => {
    expect(quienEscribio(mensaje({}), "Ana")).toBe("Ana");
    expect(quienEscribio(mensaje({ autor: "afuera" }), "Ana")).toBe(
      "Fuera de Eventia",
    );
    expect(
      quienEscribio(mensaje({ autor: "persona", autor_nombre: "Luz" }), "Ana"),
    ).toBe("Luz");
    expect(
      quienEscribio(
        mensaje({
          autor: "afuera",
          autor_nombre: "Respuesta automática de Meta",
        }),
        "Ana",
      ),
    ).toBe("Respuesta automática de Meta");
    const grupos = porDia(
      [
        mensaje({ id: 1, enviado_en: "2026-12-20T15:00:00Z" }),
        mensaje({ id: 2 }),
        mensaje({ id: 3 }),
      ],
      AHORA,
    );
    expect(grupos.map((g) => [g.dia, g.mensajes.length])).toEqual([
      ["Ayer", 1],
      ["Hoy", 2],
    ]);
  });
});

describe("posponer", () => {
  it("las opciones caen a las 9 de Chile", () => {
    // El 21-12-2026 es lunes: «El lunes» es el de la otra semana.
    expect(
      opcionesParaPosponer(AHORA).map((o) => [
        o.texto,
        cuandoVuelve(o.hasta, AHORA),
      ]),
    ).toEqual([
      ["En 3 horas", "Hoy 04:30"],
      ["Mañana", "Mañana 09:00"],
      ["El lunes", "28 dic 09:00"],
    ]);
    const domingo = new Date("2026-12-20T15:00:00Z");
    expect(opcionesParaPosponer(domingo).map((o) => o.texto)).toEqual([
      "En 3 horas",
      "Mañana",
    ]);
    expect(enChile("2026-12-22", "09:00")).toBe("2026-12-22T12:00:00.000Z");
  });

  it("avisa si para entonces ya pasaron las 24 horas", () => {
    const escribio = "2026-12-21T04:00:00Z";
    expect(pasaLas24Horas(escribio, "2026-12-21T07:30:00Z")).toBe(false);
    expect(pasaLas24Horas(escribio, "2026-12-22T12:00:00Z")).toBe(true);
  });

  it("cumplida la hora es un recordatorio", () => {
    const con = (pospuesta_hasta: string | null) =>
      postergacion({ pospuesta_hasta }, AHORA.getTime());
    expect(con(null)).toBeNull();
    expect(con("2026-12-21T05:00:00Z")).toBe("pospuesta");
    expect(con("2026-12-21T04:00:00Z")).toBe("recordatorio");
  });
});

describe("las respuestas guardadas", () => {
  it("la barra vale al empezar una palabra, no dentro de otra", () => {
    expect(loQueSigueALaBarra("/")).toBe("");
    expect(loQueSigueALaBarra("Hola /lle")).toBe("lle");
    expect(loQueSigueALaBarra("niños y/o")).toBeNull();
    expect(loQueSigueALaBarra("https://x.cl/")).toBeNull();
    expect(loQueSigueALaBarra("/llegar ya")).toBeNull();
  });

  it("se inserta tal cual, sin perder lo escrito antes", () => {
    expect(insertarRespuesta("Hola Ana. /pre", "Son $1.000 y $& más")).toBe(
      "Hola Ana. Son $1.000 y $& más",
    );
  });
});

describe("lo escrito a medias", () => {
  beforeEach(() => sessionStorage.clear());
  it("queda por chat y por persona, y vacío se borra", () => {
    guardarBorrador("u1", 7, "Hola");
    expect(leerBorrador("u1", 7)).toBe("Hola");
    expect(leerBorrador("u1", 8)).toBe("");
    expect(leerBorrador("u2", 7)).toBe("");
    guardarBorrador("u1", 7, " ");
    expect(sessionStorage.length).toBe(0);
  });
});

describe("a cargo y notas (doc 28 §15)", () => {
  it("la nota queda entre los mensajes, por su hora", () => {
    const nota = {
      id: 1,
      texto: "Pidió factura",
      autor_nombre: "Ana",
      // La base la entrega con otro formato de hora.
      created_at: "2026-12-21T04:05:00+00:00",
    };
    const orden = conNotas(
      [
        mensaje({ id: 1 }),
        mensaje({ id: 2, enviado_en: "2026-12-21T04:10:00Z" }),
      ],
      [nota],
    ).map((x) => ("nota" in x ? "nota" : x.mensaje.id));
    expect(orden).toEqual([1, "nota", 2]);
  });

  it("de BelIA se ve solo la última nota; las de una persona, siempre", () => {
    const nota = (id: number, autor_nombre: string) => ({
      id,
      texto: "x",
      autor_nombre,
      created_at: "2026-12-21T04:05:00+00:00",
    });
    const r = notasALaVista([
      nota(1, "BelIA"),
      nota(2, "Camila"),
      nota(3, "BelIA"),
      nota(4, "Eventia"),
    ]);
    expect(r.notas.map((n) => n.id)).toEqual([2, 3, 4]);
    expect(r.anteriores).toBe(1);
    expect(notasALaVista([]).anteriores).toBe(0);
  });

  it("el borrador de la nota no se mezcla con el de la respuesta", () => {
    guardarBorrador("u", "7:nota", "interno");
    expect(leerBorrador("u", 7)).toBe("");
    expect(leerBorrador("u", "7:nota")).toBe("interno");
  });

  it("las iniciales", () => {
    expect(iniciales(" Ana maría Pérez ")).toBe("AM");
    expect(iniciales("")).toBe("");
  });
});

describe("con qué se abre un archivo", () => {
  it("foto y documento en el visor; audio y video con su reproductor", () => {
    const firmada = "https://x/a.pdf?token=1";
    expect(comoSeVe("file", firmada)).toBe("visor");
    expect(comoSeVe("image", "https://x/sin-extension")).toBe("visor");
    expect(comoSeVe("anuncio", "https://x/sin-extension")).toBe("visor");
    expect(comoSeVe("audio", "https://x/a.mp4")).toBe("audio");
    expect(comoSeVe("video", "https://x/a.mp4")).toBe("video");
    expect(comoSeVe("file", "https://x/a.xlsx?token=1")).toBe("enlace");
  });
});

describe("esperaRespuesta", () => {
  const m = (id: number, sentido: "entra" | "sale", estado = "enviado") =>
    ({ id, sentido, estado }) as Parameters<typeof esperaRespuesta>[0][number];

  it("es el último del cliente, aunque lo nuestro no haya salido", () => {
    expect(esperaRespuesta([m(1, "entra"), m(2, "sale", "fallo")])).toBe(1);
  });
  it("respondido o vacío, no espera", () => {
    expect(esperaRespuesta([m(1, "entra"), m(2, "sale")])).toBeNull();
    expect(esperaRespuesta([])).toBeNull();
  });
});
