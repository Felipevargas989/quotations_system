import type {
  LineaDelActa,
  OferenteDelActa,
} from "../../services/aprendizajes.service";
import { montoDe, puntos } from "./lineasDeLaComparacion";

// CÓMO FUE LA LICITACIÓN, SEGÚN EL ACTA (decisión 165 del doc 17, 14-12).
// Aquí, lo que la pantalla saca del cuadro de puntajes que guardó el motor,
// sin dibujar nada: el orden, el lugar de cada uno y el resultado en una
// frase. Los puntos son los del acta; solo se resta entre totales.

/** Primero a quien se adjudicó, después por puntaje y al final los fuera. */
export const enOrdenDelActa = (l: LineaDelActa): OferenteDelActa[] => {
  const grupo = { gano: 0, evaluada: 1, fuera: 2 };
  return [...l.oferentes].sort(
    (a, b) =>
      grupo[a.estado] - grupo[b.estado] || (b.total ?? -1) - (a.total ?? -1),
  );
};

/** «Ganó», «2° lugar», «Fuera»; sin puntaje no se inventa un lugar. */
export function lugarDe(l: LineaDelActa, o: OferenteDelActa): string {
  if (o.estado === "gano") return "Ganó";
  if (o.estado === "fuera") return "Fuera";
  const total = o.total;
  if (total === null) return "No ganó";
  const antes = l.oferentes.filter(
    (x) => x.estado !== "fuera" && x.total !== null && x.total > total,
  ).length;
  // Un empate en el primer puntaje que se resolvió por otro lado.
  return antes === 0 ? "No ganó" : `${antes + 1}° lugar`;
}

const plata = (n: number) => `$${n.toLocaleString("es-CL")}`;

export type Resultado = {
  titulo: string;
  /** La diferencia de precio con el otro; null si no se sabe. */
  detalle: string | null;
  ganasteTu: boolean;
};

/** El resultado en una frase: «Ganaste por 0,1 puntos». */
export function resultadoDe(l: LineaDelActa): Resultado {
  const orden = enOrdenDelActa(l);
  const ganadores = orden.filter((o) => o.estado === "gano");
  const tu = orden.find((o) => o.es_tuya);
  if (ganadores.length === 0) {
    return {
      titulo: "El acta no muestra a quién se adjudicó",
      detalle: null,
      ganasteTu: false,
    };
  }
  const ganasteTu = tu?.estado === "gano";
  const ganador = ganasteTu && tu ? tu : ganadores[0];
  // Contra quién se mide: contra ti si perdiste; si no, contra el segundo.
  // Con varios ganadores no hay una sola diferencia que contar.
  const otro =
    ganadores.length > 1
      ? undefined
      : !ganasteTu && tu
        ? tu
        : orden.find((o) => o.estado === "evaluada");
  const ventaja =
    otro &&
    otro.estado !== "fuera" &&
    ganador.total !== null &&
    otro.total !== null
      ? ganador.total - otro.total
      : 0;
  const por = ventaja > 0 ? ` por ${puntos(ventaja)}` : "";
  const suyo = montoDe(ganador.precio);
  const delOtro = otro ? montoDe(otro.precio) : null;
  const diferencia = suyo !== null && delOtro !== null ? delOtro - suyo : 0;
  const titulo = ganasteTu
    ? `Ganaste${por}`
    : tu?.estado === "fuera"
      ? `Quedaste fuera de bases; ganó ${ganador.nombre}`
      : tu
        ? `Perdiste${por}; ganó ${ganador.nombre}`
        : `Ganó ${ganadores.map((g) => g.nombre).join(" y ")}${por}`;
  return {
    titulo,
    detalle:
      diferencia === 0 || !otro
        ? null
        : `${ganasteTu ? "Ofertaste" : "Ofertó"} ${plata(Math.abs(diferencia))} ${
            diferencia > 0 ? "menos" : "más"
          } que ${otro.es_tuya ? "tú" : otro.nombre}`,
    ganasteTu,
  };
}
