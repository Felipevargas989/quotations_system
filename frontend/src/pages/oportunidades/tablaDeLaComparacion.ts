import type {
  EvaluacionDelActa,
  LineaDelActa,
  OferenteDelActa,
} from "../../services/aprendizajes.service";
import type {
  ComparacionDeOfertas,
  LineaComparada,
  OferenteComparado,
} from "../../services/comparacion.service";
import {
  lineasEnOrden,
  montoDe,
  nombreCorto,
  puntos,
} from "./lineasDeLaComparacion";

// LA HOJA DE LA COMPARACIÓN (decisión 166 del doc 17, 15-12). Felipe:
// "redúcelo a algo más simple y más explicativo... para ir entendiendo
// mercado público, ir viendo los criterios y ya". Aquí se arma la tabla sin
// dibujar nada: una fila por criterio y una columna por oferta. A quien la
// comisión evaluó se le ponen los puntos del acta; a los demás, los del
// pronóstico de la IA.

export type Celda = {
  puntos: number | null;
  /** No sacó el máximo de ese criterio. */
  pierde: boolean;
  /** Tres o cuatro palabras; vacío si no hay nada que decir. */
  motivo: string;
  /** La explicación larga, al pasar el mouse. */
  detalle: string;
  /** Lo que había puesto la IA, solo si la comisión puso otra cosa. */
  ia: number | null;
};

export type Columna = {
  clave: string;
  nombre: string;
  es_tuya: boolean;
  fuente: "acta" | "pronostico";
  gana: boolean;
  celdas: Celda[];
  total: number | null;
  precio: string;
  /** «Fuera de bases», o «En duda» en el pronóstico; vacío si cumple. */
  aviso: "" | "Fuera de bases" | "En duda";
  porQueFuera: string;
  /** En una columna del acta, el total que había pronosticado la IA. */
  ia: { total: number; fuera: boolean } | null;
};

export type CriterioDeLaHoja = {
  nombre: string;
  maximo: number | null;
  /** Cómo se gana, en una línea chica. */
  como: string;
  esPrecio: boolean;
};

export type Hoja = {
  nombre: string;
  titulo: string;
  /** La única nota, debajo de la tabla: el resumen en una o dos frases. */
  nota: string;
  /** Con el resultado a la vista: a quién daba la IA y si acertó. */
  pronostico: { texto: string; acerto: boolean | null } | null;
  tono: "bien" | "mal" | "neutro";
  criterios: CriterioDeLaHoja[];
  columnas: Columna[];
};

const RELLENO = new Set(
  "de del la las los el y e en a al por con spa ltda limitada eirl sa s cia sociedad comercial empresa empresas servicios oferta ofertas propuesta criterio cumplimiento presentacion".split(
    " ",
  ),
);

const palabras = (t: string): string[] =>
  t
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((p) => p && !RELLENO.has(p));

/** El mismo oferente: las palabras del nombre corto están en el largo. */
const mismoNombre = (a: string, b: string): boolean => {
  const x = palabras(a);
  const y = palabras(b);
  if (x.length === 0 || y.length === 0) return false;
  const [corto, largo] = x.length <= y.length ? [x, y] : [y, x];
  return corto.every((p) => largo.includes(p));
};

const ES_PRECIO = /precio|econ[oó]mic/i;

const redondo = (n: number) => Math.round(n * 10) / 10;

/** La primera parte de una frase larga, si es corta: para las comparaciones
 *  de antes, que no traen el motivo en pocas palabras. */
export const enPocas = (frase: string, largo = 60): string => {
  const corta = (frase.split(/[;:(]|[.,](?=\s|$)/)[0] ?? "").trim();
  return corta.length <= largo ? corta : "";
};

/** Qué criterio del acta es cada uno de la comparación. El acta los puede
 *  traer en otro orden (la 3567-50-LE26: precio primero), así que se
 *  emparejan por sus palabras y su puntaje, nunca por la posición. null si
 *  alguno queda sin pareja. */
export function emparejar(
  deLasBases: ReadonlyArray<{ nombre: string; maximo: number | null }>,
  delActa: ReadonlyArray<{ nombre: string; maximo: number | null }>,
): number[] | null {
  if (deLasBases.length !== delActa.length) return null;
  const pares = deLasBases.flatMap((b, i) =>
    delActa.map((a, j) => {
      const suyas = palabras(a.nombre);
      const comunes = palabras(b.nombre).filter((p) =>
        suyas.includes(p),
      ).length;
      const precio = ES_PRECIO.test(b.nombre) && ES_PRECIO.test(a.nombre);
      const peso = b.maximo !== null && b.maximo === a.maximo;
      return {
        i,
        j,
        valor: (precio ? 10 : 0) + comunes * 2 + (peso ? 3 : 0),
      };
    }),
  );
  pares.sort((x, y) => y.valor - x.valor);
  const salida: number[] = Array(deLasBases.length).fill(-1);
  const usados = new Set<number>();
  for (const p of pares) {
    if (p.valor === 0 || salida[p.i] !== -1 || usados.has(p.j)) continue;
    salida[p.i] = p.j;
    usados.add(p.j);
  }
  return salida.includes(-1) ? null : salida;
}

/** Los criterios de la comparación, con su peso sobre 100. */
function criteriosDe(
  r: ComparacionDeOfertas,
  comoSeEvalua: ReadonlyMap<string, string>,
): CriterioDeLaHoja[] {
  const suma = r.criterios.reduce((t, c) => t + c.peso, 0);
  return r.criterios.map((c) => ({
    nombre: c.nombre,
    maximo: suma > 0 ? redondo((c.peso * 100) / suma) : null,
    como:
      c.como_se_gana?.trim() || enPocas(comoSeEvalua.get(c.nombre) ?? "", 80),
    esPrecio: ES_PRECIO.test(c.nombre),
  }));
}

function columnaDelPronostico(
  o: OferenteComparado,
  criterios: readonly CriterioDeLaHoja[],
): Columna {
  return {
    clave: o.nombre,
    nombre: nombreCorto(o),
    es_tuya: o.es_tuya,
    fuente: "pronostico",
    gana: false,
    celdas: criterios.map((c, i) => {
      const n = o.notas.find((x) => x.criterio === i + 1);
      const pierde = !!n && n.nota < 100;
      return {
        puntos:
          n && c.maximo !== null ? redondo((n.nota * c.maximo) / 100) : null,
        pierde,
        motivo: c.esPrecio
          ? ""
          : n?.en_corto?.trim() || (pierde ? enPocas(n.fundamento) : ""),
        detalle: n?.fundamento ?? "",
        ia: null,
      };
    }),
    total: o.puntaje,
    precio: o.precio,
    aviso:
      o.cumple_bases === "no"
        ? "Fuera de bases"
        : o.cumple_bases === "dudoso"
          ? "En duda"
          : "",
    porQueFuera:
      o.cumple_bases === "si" ? "" : o.en_corto?.trim() || enPocas(o.por_que),
    ia: null,
  };
}

/** `orden`: qué criterio del acta va en cada fila. */
function columnaDelActa(
  o: OferenteDelActa,
  criterios: readonly CriterioDeLaHoja[],
  acta: LineaDelActa,
  orden: readonly number[],
  antes: Columna | null,
): Columna {
  return {
    clave: antes?.clave ?? o.nombre,
    nombre: antes?.nombre ?? o.nombre,
    es_tuya: o.es_tuya,
    fuente: "acta",
    gana: o.estado === "gano",
    celdas: criterios.map((c, i) => {
      const j = orden[i];
      const n = o.puntos[j] ?? null;
      const maximo = acta.criterios[j]?.maximo ?? c.maximo;
      const pierde = n !== null && maximo !== null && n < maximo;
      const previa = antes?.celdas[i];
      return {
        puntos: n,
        pierde,
        motivo:
          !pierde || c.esPrecio
            ? ""
            : o.motivos?.[j]?.trim() || (previa?.pierde ? previa.motivo : ""),
        detalle: "",
        ia:
          n !== null && previa && previa.puntos !== null && previa.puntos !== n
            ? previa.puntos
            : null,
      };
    }),
    total: o.total,
    // El de la oferta, con IVA: el acta suele traer el neto.
    precio: antes?.precio || o.precio,
    aviso: o.estado === "fuera" ? "Fuera de bases" : "",
    porQueFuera: o.por_que_fuera,
    ia:
      o.pronostico && o.pronostico.puntaje !== null
        ? {
            total: o.pronostico.puntaje,
            fuera: o.pronostico.cumple_bases === "no",
          }
        : null,
  };
}

const enOrden = (cs: Columna[]): Columna[] =>
  [...cs].sort(
    (a, b) =>
      Number(b.es_tuya) - Number(a.es_tuya) ||
      Number(b.gana) - Number(a.gana) ||
      (b.total ?? -1) - (a.total ?? -1),
  );

const conPunto = (n: number) => `$${n.toLocaleString("es-CL")}`;

/** Las dos primeras frases: un resumen, no un informe. «Ltda. Con» no corta. */
const enDosFrases = (t: string) =>
  t
    .trim()
    .replace(/(\S+\.)\s+(?=[A-ZÁÉÍÓÚÑ])/g, (todo, fin: string) =>
      /^(ltda|spa|s\.a|eirl|e\.i\.r\.l|cia|sr|sra)\.$/i.test(fin)
        ? todo
        : `${fin}\n`,
    )
    .split("\n")
    .slice(0, 2)
    .join(" ");

/** Lo que lo definió según el acta, con los nombres de la tabla. */
const notaDelActa = (
  acta: LineaDelActa,
  evaluadas: readonly Columna[],
): string =>
  enDosFrases(
    acta.oferentes.reduce(
      (t, o, i) => t.split(o.nombre).join(evaluadas[i].nombre),
      acta.que_lo_definio ?? "",
    ),
  );

/** Qué pasó, en una frase, y la nota: la del acta o, sin ella, la calculada. */
function resumenDelActa(
  columnas: readonly Columna[],
  perdida: boolean,
  notaDeLaComision: string,
): Pick<Hoja, "titulo" | "nota" | "tono"> {
  const ganadores = columnas.filter((c) => c.gana);
  const tu = columnas.find((c) => c.es_tuya);
  const evaluadas = columnas.filter((c) => c.fuente === "acta" && !c.aviso);
  const quienes = ganadores.map((g) => g.nombre).join(" y ");
  if (ganadores.length === 0) {
    return {
      titulo: perdida ? "Perdiste." : "El acta no dice quién ganó.",
      nota:
        notaDeLaComision ||
        (perdida ? "El acta no dice a quién se adjudicó." : ""),
      tono: perdida ? "mal" : "neutro",
    };
  }
  const ganaste = !!tu?.gana;
  const otro = ganaste ? evaluadas.find((c) => !c.gana) : tu;
  const ganador = ganaste && tu ? tu : ganadores[0];
  const partes: string[] = [];
  if (tu?.fuente === "acta" && tu.aviso) {
    partes.push(
      `Quedaste fuera de bases${tu.porQueFuera ? `: ${tu.porQueFuera}` : ""}.`,
    );
  } else if (evaluadas.length === 1 && columnas.length > 1) {
    partes.push(
      `La comisión evaluó una sola oferta: la ${ganaste ? "tuya" : `de ${ganador.nombre}`}.`,
    );
  } else if (otro?.fuente === "acta" && ganadores.length === 1) {
    const ventaja = (ganador.total ?? 0) - (otro.total ?? 0);
    if (ganador.total !== null && otro.total !== null && ventaja > 0) {
      partes.push(`Por ${puntos(ventaja)}.`);
    }
    const suyo = montoDe(ganador.precio);
    const delOtro = montoDe(otro.precio);
    if (suyo !== null && delOtro !== null && suyo !== delOtro) {
      partes.push(
        `${ganaste ? "Ofertaste" : "Ofertó"} ${conPunto(Math.abs(delOtro - suyo))} ${
          delOtro > suyo ? "menos" : "más"
        } que ${ganaste ? otro.nombre : "tú"}.`,
      );
    }
  }
  return {
    titulo: ganaste
      ? "Ganaste."
      : tu || perdida
        ? `Perdiste. Ganó ${quienes}`
        : `Ganó ${quienes}`,
    // Quedar fuera de bases manda sobre el resumen de la comisión.
    nota: (!tu?.aviso && notaDeLaComision) || partes.join(" "),
    tono: ganaste ? "bien" : tu || perdida ? "mal" : "neutro",
  };
}

function resumenDelPronostico(
  l: LineaComparada,
  columnas: readonly Columna[],
  perdida: boolean,
): Pick<Hoja, "titulo" | "nota" | "tono"> {
  if (perdida && l.compites) {
    return {
      titulo: "Perdiste.",
      nota: "Falta el acta con los puntajes: esto es lo que se había pronosticado.",
      tono: "mal",
    };
  }
  const va = columnas.find((c) => c.gana);
  const nota = l.que_lo_decide?.trim() ?? "";
  return {
    titulo: !va
      ? "Pronóstico"
      : va.es_tuya
        ? "Pronóstico: ganas tú"
        : `Pronóstico: gana ${va.nombre}`,
    nota,
    tono: va?.es_tuya ? "bien" : "neutro",
  };
}

const igual = (a: string, b: string) =>
  a.trim().toLowerCase() === b.trim().toLowerCase();

/** El oferente del acta y el de la comparación son el mismo. */
const esElMismo = (
  o: OferenteDelActa,
  c: Pick<Columna, "clave" | "nombre" | "es_tuya">,
): boolean =>
  o.comparado
    ? igual(c.clave, o.comparado)
    : (o.es_tuya && c.es_tuya) ||
      mismoNombre(c.clave, o.nombre) ||
      mismoNombre(c.nombre, o.nombre);

/** A quién da por ganador la IA: el de mayor probabilidad. Con empate o sin
 *  probabilidades, el de mayor puntaje si les aceptan todo. */
function elQueVaGanando(l: LineaComparada): OferenteComparado | null {
  const mayor = Math.max(0, ...l.oferentes.map((o) => o.probabilidad));
  const van = l.oferentes.filter((o) => mayor > 0 && o.probabilidad === mayor);
  return van.length === 1
    ? van[0]
    : (l.oferentes.find((o) => o.nombre === l.si_aceptan_todo) ?? null);
}

/** «La IA daba por ganador a…», y si acertó (null: no se sabe quién ganó). */
function loQueDijoLaIA(
  l: LineaComparada | undefined,
  acta: LineaDelActa | null,
  perdida: boolean,
): Hoja["pronostico"] {
  const va = l ? elQueVaGanando(l) : null;
  if (!l || !va) return null;
  const c = { clave: va.nombre, nombre: nombreCorto(va), es_tuya: va.es_tuya };
  const ganadores = acta?.oferentes.filter((o) => o.estado === "gano") ?? [];
  const con = va.probabilidad > 0 ? ` (${va.probabilidad} %)` : "";
  return {
    texto: `La IA pronosticó que ${va.es_tuya ? "ganabas tú" : `ganaba ${c.nombre}`}${con}`,
    acerto:
      ganadores.length > 0
        ? ganadores.some((o) => esElMismo(o, c))
        : perdida && l.compites && va.es_tuya
          ? false
          : null,
  };
}

/** Las tablas de la pestaña, una por línea: primero donde compites. */
export function hojasDe({
  comparacion: r,
  evaluacion,
  perdida,
  comoSeEvalua = new Map(),
}: {
  readonly comparacion: ComparacionDeOfertas | null;
  readonly evaluacion: EvaluacionDelActa | null;
  readonly perdida: boolean;
  /** De las bases, por el nombre del criterio. */
  readonly comoSeEvalua?: ReadonlyMap<string, string>;
}): Hoja[] {
  const actas = evaluacion?.lineas ?? [];
  const lineas = r ? lineasEnOrden(r) : [];
  const usadas = new Set<LineaDelActa>();
  const actaDe = (l: LineaComparada) =>
    lineas.length === 1 && actas.length === 1
      ? actas[0]
      : actas.find((a) => igual(a.nombre, l.nombre));

  const deLaComparacion = lineas.flatMap((l): Hoja[] => {
    if (!r) return [];
    const criterios = criteriosDe(r, comoSeEvalua);
    const pronostico = l.oferentes.map((o) =>
      columnaDelPronostico(o, criterios),
    );
    const acta = actaDe(l);
    if (!acta) {
      // El acta vino, pero de otras líneas: esta no se puede comparar.
      const va = elQueVaGanando(l)?.nombre;
      const columnas = enOrden(
        pronostico.map((c) => ({ ...c, gana: c.clave === va })),
      );
      return [
        {
          nombre: l.nombre,
          criterios,
          columnas,
          ...resumenDelPronostico(l, columnas, perdida),
          pronostico:
            perdida && l.compites ? loQueDijoLaIA(l, null, perdida) : null,
        },
      ];
    }
    const orden = emparejar(criterios, acta.criterios);
    // Los criterios no calzan: manda el cuadro del acta, solo.
    if (!orden) return [];
    usadas.add(acta);
    const quedan = new Set(pronostico);
    const evaluadas = acta.oferentes.map((o) => {
      const antes = [...quedan].find((c) => esElMismo(o, c)) ?? null;
      if (antes) quedan.delete(antes);
      return columnaDelActa(o, criterios, acta, orden, antes);
    });
    const columnas = enOrden([...evaluadas, ...quedan]);
    return [
      {
        nombre: l.nombre,
        criterios,
        columnas,
        ...resumenDelActa(
          columnas,
          perdida && l.compites,
          notaDelActa(acta, evaluadas),
        ),
        pronostico: loQueDijoLaIA(l, acta, perdida),
      },
    ];
  });

  const soloDelActa = actas
    .filter((a) => !usadas.has(a))
    .map((a): Hoja => {
      const criterios = a.criterios.map((c) => ({
        ...c,
        como: "",
        esPrecio: ES_PRECIO.test(c.nombre),
      }));
      const orden = criterios.map((_, i) => i);
      const evaluadas = a.oferentes.map((o) =>
        columnaDelActa(o, criterios, a, orden, null),
      );
      const columnas = enOrden(evaluadas);
      return {
        nombre: a.nombre,
        criterios,
        columnas,
        ...resumenDelActa(columnas, perdida, notaDelActa(a, evaluadas)),
        pronostico: loQueDijoLaIA(
          lineas.find((l) => actaDe(l) === a),
          a,
          perdida,
        ),
      };
    });
  return [...deLaComparacion, ...soloDelActa];
}
