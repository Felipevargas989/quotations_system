import { describe, expect, it } from "vitest";
import type {
  AdjuntoDeOportunidad,
  ValidacionDeDocumentos,
} from "../../services/oportunidades.service";
import {
  cumplidoPorLaValidacion,
  laValidacionEstaAlDia,
} from "./cumplidoPorLaValidacion";

// DECISIÓN 158 DEL DOC 17 (02-12): lo que la validación al día ya dio por
// cumplido no falta. Los datos son los de la 1532886-7-LE26 (oportunidad
// 23433, validación 49), medidos en producción el 02-12.

const OS10_DE_LAS_BASES =
  "Registro de empresa de guardias o guardias de seguridad ante OS10 de Carabineros";
const OS10 = "AUTOIZACION RENOVAC. EMPRESA 2024.pdf";

const adjunto = (
  id: number,
  nombre: string,
  creado_en: string,
  editado_en: string | null = null,
) => ({ id, nombre, creado_en, editado_en }) as AdjuntoDeOportunidad;

const POSTULACION = [
  adjunto(
    1027,
    "Formulario N°1 - Identificación del oferente - firmado.pdf",
    "2026-12-01T20:54:25Z",
  ),
  adjunto(1052, OS10, "2026-12-02T21:57:29.169Z"),
];
const CARPETA = [{ nombre: "Patente 2 SEM 2026.pdf" }];

const VALIDACION_49 = {
  id: 49,
  estado: "listo",
  creado_en: "2026-12-02T21:57:32.857Z",
  terminado_en: "2026-12-02T21:58:41.488Z",
  archivos: [
    {
      nombre: "Formulario N°1 - Identificación del oferente - firmado.pdf",
      carpeta: "1. Administrativa",
    },
    {
      nombre: "Orden de compra - 5040-533-AG23.pdf",
      carpeta:
        "2. Técnica, dentro de «Formulario N°3 - Experiencia del oferente - firmado.pdf»",
    },
    { nombre: OS10, carpeta: "1. Administrativa" },
    { nombre: "Patente 2 SEM 2026.pdf", carpeta: "1. Administrativa" },
  ],
  resultado: {
    listo: "si",
    requisitos: [
      {
        que: "Registro de empresa de guardias o de guardias de seguridad ante OS10 de Carabineros de Chile, vigente",
        donde: OS10,
        estado: "cumple",
        gravedad: "menor",
        observacion: "Es la autorización OS10 de la empresa de seguridad.",
      },
    ],
    otros_problemas: [],
  },
} as unknown as ValidacionDeDocumentos;

const FALTA = { nombre: OS10_DE_LAS_BASES, estado: "falta" as const };

describe("decisión 158: lo que la validación al día ya encontró no falta", () => {
  it("el caso real: el OS10 cumple en «AUTOIZACION RENOVAC. EMPRESA 2024.pdf»", () => {
    expect(laValidacionEstaAlDia(VALIDACION_49, POSTULACION, CARPETA)).toBe(
      true,
    );
    expect(
      cumplidoPorLaValidacion(FALTA, VALIDACION_49, POSTULACION, CARPETA),
    ).toBe(true);
  });

  it("validación vieja: subieron algo después, el aviso sigue", () => {
    const despues = [
      ...POSTULACION,
      adjunto(1060, "Otro.pdf", "2026-12-02T22:30:00Z"),
    ];
    expect(
      cumplidoPorLaValidacion(FALTA, VALIDACION_49, despues, CARPETA),
    ).toBe(false);
  });

  it("validación vieja: editaron un documento después, el aviso sigue", () => {
    const editado = [
      POSTULACION[0],
      adjunto(1052, OS10, "2026-12-02T21:57:29Z", "2026-12-02T23:00:00Z"),
    ];
    expect(
      cumplidoPorLaValidacion(FALTA, VALIDACION_49, editado, CARPETA),
    ).toBe(false);
  });

  it("validación vieja: quitaron el archivo donde estaba, el aviso sigue", () => {
    expect(
      cumplidoPorLaValidacion(FALTA, VALIDACION_49, [POSTULACION[0]], CARPETA),
    ).toBe(false);
  });

  it("validación vieja: quitaron otro archivo que leyó, el aviso sigue", () => {
    expect(cumplidoPorLaValidacion(FALTA, VALIDACION_49, POSTULACION, [])).toBe(
      false,
    );
  });

  it("lo vencido no lo tapa la IA: lo decide la fecha de la carpeta", () => {
    expect(
      cumplidoPorLaValidacion(
        { ...FALTA, estado: "vencido" },
        VALIDACION_49,
        POSTULACION,
        CARPETA,
      ),
    ).toBe(false);
  });

  it("la validación 50: el OS10 en «revisar» (es de la empresa subcontratada) también lo encontró", () => {
    const v50 = {
      ...VALIDACION_49,
      id: 50,
      creado_en: "2026-12-02T23:18:01.056Z",
      resultado: {
        ...VALIDACION_49.resultado,
        listo: "casi",
        requisitos: [
          {
            ...VALIDACION_49.resultado!.requisitos[0],
            estado: "revisar",
            gravedad: "menor",
            observacion:
              "La autorización OS10 está vigente hasta noviembre de 2027, pero es de Seguridad VIP Pablo Mondaca y Nicole Acuña SpA (RUT 76.944.489-0), no de Valle del Sol.",
          },
        ],
      },
    } as unknown as ValidacionDeDocumentos;
    expect(cumplidoPorLaValidacion(FALTA, v50, POSTULACION, CARPETA)).toBe(
      true,
    );
  });

  it("si la validación no dice dónde, o dice que falta, o es de otro requisito, sigue faltando", () => {
    const con = (q: Record<string, string>) =>
      ({
        ...VALIDACION_49,
        resultado: {
          ...VALIDACION_49.resultado,
          requisitos: [{ ...VALIDACION_49.resultado!.requisitos[0], ...q }],
        },
      }) as ValidacionDeDocumentos;
    for (const v of [
      con({ donde: "" }),
      con({ estado: "falta" }),
      con({ que: "Boleta de garantía de seriedad de la oferta" }),
    ]) {
      expect(cumplidoPorLaValidacion(FALTA, v, POSTULACION, CARPETA)).toBe(
        false,
      );
    }
  });

  it("sin validación terminada no resuelve nada", () => {
    for (const v of [
      null,
      undefined,
      { ...VALIDACION_49, estado: "procesando" } as ValidacionDeDocumentos,
    ]) {
      expect(cumplidoPorLaValidacion(FALTA, v, POSTULACION, CARPETA)).toBe(
        false,
      );
    }
  });
});
