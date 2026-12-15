import type {
  ComparacionDeOfertas,
  LecturaDeUnaOferta,
  LineaComparada,
  OferenteComparado,
} from "../../services/comparacion.service";

// LA COMPARACIÓN, LÍNEA POR LÍNEA (decisión 125 del doc 17, 11-11). Felipe,
// con la 5040-14-LE26: "recuerda que son dos líneas que se podrían postular
// de forma independiente" y, viendo la pantalla de antes, "debemos mejorar
// esta interfaz". Aquí, lo que la pantalla saca de lo que guardó el motor,
// sin dibujar nada. Desde la decisión 166, la tabla se arma en
// `tablaDeLaComparacion`.

/** Cómo se muestra un oferente: su nombre corto de «La competencia». */
export const nombreCorto = (o: OferenteComparado): string =>
  o.corto?.trim() || o.nombre;

/** «$16.855.993 IVA incluido» → 16855993; null si no trae un monto. */
export const montoDe = (precio: string): number | null => {
  const m = /\$\s?(\d{1,3}(?:\.\d{3})+|\d+)/.exec(precio);
  return m ? Number(m[1].replace(/\./g, "")) : null;
};

export const puntos = (n: number): string => {
  const d = Math.round(n * 10) / 10;
  return `${d.toLocaleString("es-CL")} ${d === 1 ? "punto" : "puntos"}`;
};

const elMejor = (xs: OferenteComparado[]): OferenteComparado | null =>
  xs.reduce<OferenteComparado | null>(
    (mejor, o) =>
      !mejor ||
      o.puntaje > mejor.puntaje ||
      (o.puntaje === mejor.puntaje && o.probabilidad > mejor.probabilidad)
        ? o
        : mejor,
    null,
  );

/** El motor entrega siempre las líneas (`conLineas`, decisión 125). Por si
 *  responde uno de antes (un despliegue a medias): con lo de antes, una sola
 *  línea, igual que la arma el motor. Así la pestaña no se cae. */
export function conLineas(r: ComparacionDeOfertas): ComparacionDeOfertas {
  if (Array.isArray(r.lineas)) return r;
  const oferentes = r.oferentes ?? [];
  return {
    ...r,
    lineas:
      oferentes.length === 0
        ? []
        : [
            {
              nombre: "",
              tope: "",
              compites: oferentes.some((o) => o.es_tuya),
              que_lo_decide: "",
              ganador_probable: r.ganador_probable ?? "",
              oferentes,
              si_aceptan_todo: elMejor(oferentes)?.nombre ?? null,
              a_la_letra:
                elMejor(oferentes.filter((o) => o.cumple_bases === "si"))
                  ?.nombre ?? null,
            },
          ],
  };
}

/** Primero las líneas en que compite la empresa. */
export const lineasEnOrden = (r: ComparacionDeOfertas): LineaComparada[] => [
  ...r.lineas.filter((l) => l.compites),
  ...r.lineas.filter((l) => !l.compites),
];

/** Lo que Mercado Público no entregó, ni al reintentar (decisión 163): de
 *  los archivos de la competencia, cuántos faltan. El motor lo anota con un
 *  motivo que empieza con «Mercado Público»; los comprimidos no cuentan
 *  (no se traen a propósito). */
export function faltanDeMercadoPublico(
  lectura: LecturaDeUnaOferta[] | undefined,
): { faltan: number; de: number } {
  const deLosDemas = (lectura ?? []).filter((l) => !l.es_tuya);
  const faltan = deLosDemas
    .flatMap((l) => l.sin_traer)
    .filter((s) => s.motivo.startsWith("Mercado Público")).length;
  return {
    faltan,
    de: deLosDemas.reduce((n, l) => n + l.total, 0) + faltan,
  };
}
