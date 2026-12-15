import { describe, expect, it } from "vitest";
import { ACTA_FLORIDA, ACTA_GANADA } from "./actaDePrueba";
import { CASO, FLORIDA } from "./comparacionDePrueba";
import {
  type Columna,
  emparejar,
  enPocas,
  hojasDe,
} from "./tablaDeLaComparacion";

// LA TABLA DE LA COMPARACIÓN (decisión 166, 15-12): qué número y qué motivo
// va en cada celda, de dónde sale y qué se dice arriba.

const numeros = (c: Columna) => c.celdas.map((x) => x.puntos);
const motivos = (c: Columna) => c.celdas.map((x) => x.motivo);

describe("La tabla, con el acta leída (3567-50-LE26)", () => {
  const [hoja, ...mas] = hojasDe({
    comparacion: FLORIDA,
    evaluacion: ACTA_FLORIDA,
    perdida: true,
  });
  const [tu, hacienda, basilic] = hoja.columnas;

  it("una sola hoja: perdiste, quién ganó y que se evaluó una sola oferta", () => {
    expect(mas).toEqual([]);
    expect(hoja).toMatchObject({
      titulo: "Perdiste. Ganó Hacienda del Sol",
      // La del acta, en dos frases y con el nombre de la tabla.
      nota: "Hacienda del Sol fue la única oferta evaluada en el acta y obtuvo 95 puntos. Solo perdió los 5 del criterio de desarrollo local por estar a más de 25 km.",
      tono: "mal",
    });
  });

  it("los puntos del acta van en su criterio, aunque el acta los traiga en otro orden", () => {
    expect(hacienda).toMatchObject({
      nombre: "Hacienda del Sol",
      fuente: "acta",
      gana: true,
      total: 95,
      // El de su oferta, con IVA; el acta trae el neto.
      precio: "$16.000.000 IVA incluido",
    });
    expect(numeros(hacienda)).toEqual([45, 40, 5, 0, 5]);
    expect(motivos(hacienda)).toEqual(["", "", "", "Queda más lejos", ""]);
  });

  it("a quien la comisión no evaluó le queda el pronóstico, en puntos", () => {
    expect(tu).toMatchObject({
      es_tuya: true,
      fuente: "pronostico",
      gana: false,
      total: 99.2,
    });
    expect(numeros(tu)).toEqual([45, 39.2, 5, 5, 5]);
    expect(motivos(tu)).toEqual(["", "", "", "Por confirmar", ""]);
    expect(numeros(basilic)).toEqual([22.5, 40, 2.5, 5, 0]);
    // Sin el motivo corto, la primera parte del fundamento si es breve.
    expect(motivos(basilic)).toEqual([
      "Sin ensaladas",
      "",
      "El total en palabras no coincide con la cifra",
      "",
      "No lo presentó",
    ]);
    expect(basilic.aviso).toBe("En duda");
  });
});

describe("Lo que había pronosticado la IA, al lado de lo que pasó", () => {
  const de = (
    comparacion: typeof FLORIDA | null,
    evaluacion: typeof ACTA_FLORIDA | null,
    perdida = true,
  ) => hojasDe({ comparacion, evaluacion, perdida })[0];

  it("con el acta: a quién daba, si acertó, y su número solo donde la comisión puso otro", () => {
    const h = de(FLORIDA, ACTA_FLORIDA);
    expect(h.pronostico).toEqual({
      texto: "La IA pronosticó que ganabas tú (58 %)",
      acerto: false,
    });
    const [tu, hacienda] = h.columnas;
    expect(hacienda.celdas.map((c) => c.ia)).toEqual([
      null,
      38.8,
      null,
      5,
      null,
    ]);
    expect(hacienda.ia).toEqual({ total: 98.8, fuera: false });
    expect(tu.ia).toBeNull();
  });

  it("manda la probabilidad, no el puntaje: acertó si ganó el que daba más probable", () => {
    const [l] = FLORIDA.lineas ?? [];
    const otra = {
      ...FLORIDA,
      lineas: [
        {
          ...l,
          oferentes: l.oferentes.map((o) => ({
            ...o,
            probabilidad: /Hacienda/.test(o.nombre) ? 60 : 20,
          })),
        },
      ],
    };
    expect(de(otra, ACTA_FLORIDA).pronostico).toEqual({
      texto: "La IA pronosticó que ganaba Hacienda del Sol (60 %)",
      acerto: true,
    });
    expect(de(otra, null, false).titulo).toBe(
      "Pronóstico: gana Hacienda del Sol",
    );
    // Perdida sin acta: no se sabe quién ganó.
    expect(de(otra, null).pronostico?.acerto).toBeNull();
  });

  it("sin acta: perdida y daba que ganabas tú, no acertó; todavía sin resultado, no se dice", () => {
    expect(de(FLORIDA, null).pronostico?.acerto).toBe(false);
    expect(de(FLORIDA, null, false).pronostico).toBeNull();
    expect(de(null, ACTA_GANADA, false).pronostico).toBeNull();
  });
});

describe("Antes del acta, el pronóstico", () => {
  it("quién va ganando y qué lo decide; si ya se perdió, lo dice y que falta el acta", () => {
    const de = (perdida: boolean) =>
      hojasDe({ comparacion: FLORIDA, evaluacion: null, perdida })[0];
    expect(de(false)).toMatchObject({
      titulo: "Pronóstico: ganas tú",
      nota: "El precio: las dos cumplen todo",
      tono: "bien",
    });
    expect(de(true)).toMatchObject({ titulo: "Perdiste.", tono: "mal" });
    expect(de(true).nota).toMatch(/Falta el acta/);
  });

  it("una tabla por línea, primero donde compites", () => {
    const hojas = hojasDe({
      comparacion: CASO,
      evaluacion: null,
      perdida: false,
    });
    expect(hojas.map((h) => [h.nombre, h.titulo])).toEqual([
      ["Línea 1 · Alimentación", "Pronóstico: gana TEXTUM"],
      ["Línea 2 · Técnica", "Pronóstico: gana BPM EVENTOS SPA"],
    ]);
    expect(
      hojas[1].columnas.find((c) => c.nombre.startsWith("BLISS"))?.aviso,
    ).toBe("Fuera de bases");
  });

  it("cómo se gana: lo que dijo la IA o, en una de antes, lo de las bases si es corto", () => {
    const [h] = hojasDe({
      comparacion: FLORIDA,
      evaluacion: null,
      perdida: false,
      comoSeEvalua: new Map([
        [
          "Programa de integridad",
          "Presentar el programa y su respaldo; si no, 0 puntos.",
        ],
        ["Precio", "No se usa: ya lo dijo la IA."],
      ]),
    });
    expect(h.criterios.map((c) => c.como)).toEqual([
      "Ofrecer el menú igual al pedido",
      "El más barato se lleva los 40",
      "",
      "",
      "Presentar el programa y su respaldo",
    ]);
  });
});

describe("El acta sola, o que no calza con la comparación", () => {
  it("ganaste: por cuánto, y quien quedó fuera al final con su aviso", () => {
    const [h] = hojasDe({
      comparacion: null,
      evaluacion: ACTA_GANADA,
      perdida: false,
    });
    expect(h).toMatchObject({
      titulo: "Ganaste.",
      nota: "Con Basilic decidió el precio; con BPM, la experiencia.",
      tono: "bien",
    });
    expect(h.columnas.map((c) => [c.total, c.aviso])).toEqual([
      [98.6, ""],
      [98.5, ""],
      [90, ""],
      [null, "Fuera de bases"],
    ]);
  });

  it("sin el resumen del acta, la nota la calcula la pantalla; «Ltda. Con» no corta la frase", () => {
    const nota = (que_lo_definio: string) =>
      hojasDe({
        comparacion: null,
        perdida: false,
        evaluacion: {
          ...ACTA_GANADA,
          lineas: [{ ...ACTA_GANADA.lineas[0], que_lo_definio }],
        },
      })[0].nota;
    expect(nota("")).toBe(
      "Por 0,1 puntos. Ofertaste $57.600 menos que Basilic Banquetería.",
    );
    expect(nota("Ganó a Basilic Ltda. Con 98,6. BPM, atrás. Sobra.")).toBe(
      "Ganó a Basilic Ltda. Con 98,6. BPM, atrás.",
    );
  });

  it("quedaste fuera de bases: lo dice con el porqué", () => {
    const l = ACTA_GANADA.lineas[0];
    const [h] = hojasDe({
      comparacion: null,
      perdida: true,
      evaluacion: {
        fecha: null,
        lineas: [
          {
            ...l,
            oferentes: l.oferentes.map((o) =>
              o.es_tuya
                ? { ...o, estado: "fuera", por_que_fuera: "sin garantía" }
                : o.nombre.startsWith("Basilic")
                  ? { ...o, estado: "gano" }
                  : o,
            ),
          },
        ],
      },
    });
    expect(h.titulo).toBe("Perdiste. Ganó Basilic Banquetería");
    expect(h.nota).toBe("Quedaste fuera de bases: sin garantía.");
  });

  it("si los criterios no calzan, manda el cuadro del acta: no se inventan parejas", () => {
    const hojas = hojasDe({
      comparacion: {
        ...FLORIDA,
        criterios: FLORIDA.criterios.slice(0, 4),
      },
      evaluacion: ACTA_FLORIDA,
      perdida: true,
    });
    expect(hojas).toHaveLength(1);
    expect(hojas[0].criterios[0].nombre).toBe("Oferta económica");
    expect(hojas[0].columnas).toHaveLength(1);
    expect(emparejar([{ nombre: "Uno", maximo: 1 }], [])).toBeNull();
  });
});

it("la primera parte de una frase, solo si es corta; un precio no se parte", () => {
  expect(enPocas("Menú parecido, sin ensaladas.")).toBe("Menú parecido");
  expect(enPocas("$15.470.000 (Basilic) / 2")).toBe("$15.470.000");
  expect(enPocas("a".repeat(61))).toBe("");
});
