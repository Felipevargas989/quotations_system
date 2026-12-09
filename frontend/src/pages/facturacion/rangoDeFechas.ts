import type { DocumentoDeLaLista } from "../../services/documentosTributarios.service";

/**
 * EL RANGO DE FECHAS DE LA LISTA (doc 19 §9.69, 09-12; el diseño por
 * origen que aprobó Felipe, punto 5): atajos («Este mes», «Mes pasado»,
 * «Últimos 3 meses», «Temporada», «Este año») o «Elegir fechas». Se
 * recuerda por usuario como el tipo: el atajo se guarda como atajo, así
 * «Este mes» sigue al calendario; las fechas elegidas, como fechas.
 */

export type Atajo =
  | "mes"
  | "mes_pasado"
  | "tres_meses"
  | "temporada"
  | "anio"
  | "elegir";

export const ATAJOS: { value: Atajo; label: string }[] = [
  { value: "mes", label: "Este mes" },
  { value: "mes_pasado", label: "Mes pasado" },
  { value: "tres_meses", label: "Últimos 3 meses" },
  { value: "temporada", label: "Temporada (01-09 al 28-02)" },
  { value: "anio", label: "Este año" },
  { value: "elegir", label: "Elegir fechas" },
];

export interface Rango {
  atajo: Atajo;
  desde: string;
  hasta: string;
}

const dd = (n: number) => String(n).padStart(2, "0");
/** El último día del mes `m` (1 a 12) del año `a`. */
const ultimo = (a: number, m: number) =>
  new Date(Date.UTC(a, m, 0)).getUTCDate();
const primeroDe = (a: number, m: number) => `${a}-${dd(m)}-01`;
const finDe = (a: number, m: number) => `${a}-${dd(m)}-${dd(ultimo(a, m))}`;
/** El mes `m` corrido `k` meses (negativo, hacia atrás). */
const correr = (a: number, m: number, k: number): [number, number] => {
  const t = a * 12 + (m - 1) + k;
  return [Math.floor(t / 12), (t % 12) + 1];
};

/** Las fechas de un atajo, desde el día de hoy en Chile (AAAA-MM-DD).
 *  La temporada va del 01-09 al último día de febrero; entre marzo y
 *  agosto, la última que terminó. «Elegir fechas» no tiene fechas propias:
 *  devuelve las del mes, para partir. */
export const rangoDelAtajo = (
  atajo: Atajo,
  hoy: string,
): { desde: string; hasta: string } => {
  const [a, m] = hoy.split("-").map(Number);
  switch (atajo) {
    case "mes_pasado": {
      const [pa, pm] = correr(a, m, -1);
      return { desde: primeroDe(pa, pm), hasta: finDe(pa, pm) };
    }
    case "tres_meses": {
      const [ia, im] = correr(a, m, -2);
      return { desde: primeroDe(ia, im), hasta: finDe(a, m) };
    }
    case "temporada": {
      const inicio = m >= 9 ? a : a - 1;
      return { desde: `${inicio}-09-01`, hasta: finDe(inicio + 1, 2) };
    }
    case "anio":
      return { desde: `${a}-01-01`, hasta: `${a}-12-31` };
    default:
      return { desde: primeroDe(a, m), hasta: finDe(a, m) };
  }
};

const VALIDOS = new Set<string>(ATAJOS.map((x) => x.value));
const esFecha = (x: unknown): x is string =>
  typeof x === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x);
const llave = (usuario: string) => `eventia_facturacion_rango:${usuario}`;

/** El rango guardado del usuario, puesto al día con hoy. Sin nada (o con
 *  algo roto), «Este mes». */
export const rangoGuardado = (
  usuario: string | null | undefined,
  hoy: string,
): Rango => {
  const deFabrica: Rango = { atajo: "mes", ...rangoDelAtajo("mes", hoy) };
  if (!usuario) return deFabrica;
  try {
    const crudo = localStorage.getItem(llave(usuario));
    if (crudo == null) return deFabrica;
    const v = JSON.parse(crudo) as Partial<Rango> | null;
    if (!v || !VALIDOS.has(String(v.atajo))) return deFabrica;
    const atajo = v.atajo as Atajo;
    if (atajo !== "elegir") return { atajo, ...rangoDelAtajo(atajo, hoy) };
    if (esFecha(v.desde) && esFecha(v.hasta) && v.desde <= v.hasta)
      return { atajo, desde: v.desde, hasta: v.hasta };
    return deFabrica;
  } catch {
    return deFabrica;
  }
};

export const guardarRango = (usuario: string | null | undefined, r: Rango) => {
  if (!usuario) return;
  try {
    localStorage.setItem(
      llave(usuario),
      JSON.stringify(
        r.atajo === "elegir"
          ? { atajo: r.atajo, desde: r.desde, hasta: r.hasta }
          : { atajo: r.atajo },
      ),
    );
  } catch {
    /* sin almacenamiento: «Este mes» la próxima vez */
  }
};

/** ¿El rango toma más de un mes? Entonces la lista va con una línea por
 *  mes y su subtotal. */
export const variosMeses = (desde: string, hasta: string) =>
  desde.slice(0, 7) !== hasta.slice(0, 7);

export interface MesDeLaLista {
  /** AAAA-MM, o "" para lo que espera «Comprobar» (sin fecha). */
  mes: string;
  raices: DocumentoDeLaLista[];
  /** Lo emitido ese mes, por su fecha de emisión (como el resumen: lo por
   *  confirmar no suma). */
  neto: number;
  iva: number;
  total: number;
  cantidad: number;
}

/** Las raíces repartidas por el mes de su emisión, del más nuevo al más
 *  viejo (lo sin fecha, primero); dentro de cada mes, el orden que traen.
 *  El subtotal de un mes suma lo emitido ese mes de `queSuman` (lo que se
 *  ve y es del rango: una nota de diciembre bajo una factura de noviembre
 *  suma en diciembre, aunque se vea en noviembre). */
export const porMes = (
  raices: DocumentoDeLaLista[],
  queSuman: DocumentoDeLaLista[],
): MesDeLaLista[] => {
  const meses = new Map<string, MesDeLaLista>();
  const del = (mes: string) => {
    let x = meses.get(mes);
    if (!x) {
      x = { mes, raices: [], neto: 0, iva: 0, total: 0, cantidad: 0 };
      meses.set(mes, x);
    }
    return x;
  };
  for (const d of raices)
    del(d.fecha_emision?.slice(0, 7) ?? "").raices.push(d);
  for (const d of queSuman) {
    if (d.estado !== "emitido") continue;
    const x = del(d.fecha_emision?.slice(0, 7) ?? "");
    x.neto += d.neto;
    x.iva += d.iva;
    x.total += d.total;
    x.cantidad++;
  }
  return [...meses.values()].sort((a, b) =>
    a.mes === "" ? -1 : b.mes === "" ? 1 : b.mes.localeCompare(a.mes),
  );
};
