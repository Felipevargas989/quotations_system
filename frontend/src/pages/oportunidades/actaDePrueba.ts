import type {
  EvaluacionDelActa,
  OferenteDelActa,
} from "../../services/aprendizajes.service";

// EL CASO DE LAS PRUEBAS DEL ACTA (decisión 165): la 1532886-7-LE26, la
// fiesta del funcionario de Quillón, con los puntajes de su acta del 11-12.

const oferente = (
  de: Partial<OferenteDelActa> & Pick<OferenteDelActa, "nombre">,
): OferenteDelActa => ({
  es_tuya: false,
  precio: "",
  estado: "evaluada",
  por_que_fuera: "",
  puntos: [null, null, null, null, null],
  total: null,
  pronostico: null,
  ...de,
});

const antes = (
  puntaje: number,
  probabilidad: number,
  cumple_bases: "si" | "no" | "dudoso",
  puntos?: Array<number | null>,
) => ({ puntaje, probabilidad, cumple_bases, puntos });

export const ACTA_GANADA: EvaluacionDelActa = {
  fecha: "2026-12-11",
  lineas: [
    {
      nombre: "",
      criterios: [
        { nombre: "Requisitos formales", maximo: 5 },
        { nombre: "Programa de integridad", maximo: 5 },
        { nombre: "Experiencia", maximo: 20 },
        { nombre: "Calidad de la oferta", maximo: 30 },
        { nombre: "Oferta económica", maximo: 40 },
      ],
      oferentes: [
        oferente({
          nombre: "Distribuidora Nacional Ltda.",
          estado: "fuera",
          por_que_fuera: "No cumplió los requisitos de las bases",
          pronostico: antes(42, 0, "no"),
        }),
        oferente({
          nombre: "BPM Eventos SpA",
          precio: "$11.499.999",
          puntos: [5, 5, 10, 30, 40],
          total: 90,
          pronostico: antes(100, 12, "no", [5, 5, 20, 30, 40]),
        }),
        oferente({
          nombre: "Basilic Banquetería",
          precio: "$11.947.600",
          puntos: [5, 5, 20, 30, 38.5],
          total: 98.5,
          pronostico: antes(95.9, 18, "dudoso"),
        }),
        oferente({
          nombre: "Valle del Sol Quillón SpA",
          es_tuya: true,
          precio: "$11.890.000",
          estado: "gano",
          puntos: [5, 5, 20, 30, 38.6],
          total: 98.6,
          pronostico: antes(98.8, 70, "dudoso", [5, 5, 20, 30, 38.8]),
        }),
      ],
      que_lo_definio: "Con Basilic decidió el precio; con BPM, la experiencia.",
    },
  ],
};

/** La 3567-50-LE26 (decisión 166): el acta evalúa una sola oferta y trae los
 *  criterios en otro orden que las bases, con el precio primero. */
export const ACTA_FLORIDA: EvaluacionDelActa = {
  fecha: "2026-12-09",
  lineas: [
    {
      nombre: "",
      criterios: [
        { nombre: "Oferta económica", maximo: 40 },
        { nombre: "Oferta técnica", maximo: 45 },
        { nombre: "Descentralización y desarrollo local", maximo: 5 },
        { nombre: "Requisitos formales", maximo: 5 },
        { nombre: "Programa de integridad", maximo: 5 },
      ],
      oferentes: [
        oferente({
          nombre: "SOCIEDAD GASTRONOMICA QUILLON SPA.",
          precio: "$13.445.378",
          estado: "gano",
          puntos: [40, 45, 0, 5, 5],
          motivos: ["", "", "Queda más lejos", "", ""],
          total: 95,
          pronostico: antes(98.8, 38, "si"),
        }),
      ],
      que_lo_definio:
        "SOCIEDAD GASTRONOMICA QUILLON SPA. fue la única oferta evaluada en el acta y obtuvo 95 puntos. Solo perdió los 5 del criterio de desarrollo local por estar a más de 25 km. Una tercera frase que ya sobra.",
    },
  ],
};
