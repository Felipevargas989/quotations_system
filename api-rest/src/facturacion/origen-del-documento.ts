/**
 * DE DÓNDE VIENE CADA DOCUMENTO (doc 19 §9.70, sprint b del diseño por
 * origen que aprobó Felipe el 09-12). Una sola regla para la lista de
 * Facturación y para las solicitudes de recepción:
 *
 * - Eventos: lo que tiene cotización (`quotation_id`).
 * - Cabañas y Recepción, por PRODUCTO (Felipe: *"yo creo que en cabañas,
 *   pues"*, las cabañas vendidas en recepción van a Cabañas): «Cabaña…»,
 *   lavado y tinaja, a Cabañas; lo demás de la caja (entradas, fullday,
 *   vinos), a Recepción. Lo boleteado desde Aloha (`aloha_reserva_id`), a
 *   Cabañas.
 * - Sin origen: ninguna de las anteriores (las traídas, la prueba de $100,
 *   las boletas sin turno de caja).
 * - Una nota sigue a lo que anula o rebaja (la NC de una boleta de
 *   recepción va en Recepción).
 *
 * Un documento o una solicitud con productos de los dos lados va donde su
 * primer ítem, con `mezcla` para el chip que avisa que trae otra cosa.
 *
 * §9.73 (09-12, migración 239): el origen puesto a mano en el documento
 * (`documentos_tributarios.origen`) manda sobre todo lo anterior. Así se
 * ordenaron los traídos sin cotización (Felipe: *"son todos eventos menos
 * la boleta de lavado, menos la boleta de late harvest"*).
 */

export type Origen = 'eventos' | 'cabanas' | 'recepcion' | 'sin_origen';

/** «Cabaña 2 personas», «Lavado de toallas», «Tinaja con tabla…». */
const DE_CABANAS = /caba[ñn]a|lavado|tinaja/i;

export const ladoDelProducto = (
  descripcion: string | null | undefined,
): 'cabanas' | 'recepcion' =>
  DE_CABANAS.test(descripcion ?? '') ? 'cabanas' : 'recepcion';

type Linea = { descripcion?: string | null };

/** Cabañas o Recepción por los ítems: el lado del primero, y si hay de los
 *  dos. Sin ítems, Recepción. */
export const ladoDeLasLineas = (
  lineas: readonly Linea[] | null | undefined,
) => {
  const lados = (lineas ?? []).map((l) => ladoDelProducto(l.descripcion));
  const origen = lados[0] ?? 'recepcion';
  return { origen, mezcla: lados.some((l) => l !== origen) };
};

export interface ConOrigen {
  origen: Origen;
  mezcla: boolean;
}

type DocumentoConOrigen = {
  id: number;
  origen?: string | null;
  modifica_id?: number | null;
  quotation_id?: number | string | null;
  turno_de_caja_id?: number | null;
  aloha_reserva_id?: string | null;
  detalle?: unknown;
};

/** El origen de un documento por sí mismo, sin mirar lo que modifica. */
const PUESTOS: readonly Origen[] = ['eventos', 'cabanas', 'recepcion'];

const propio = (d: DocumentoConOrigen): ConOrigen => {
  const puesto = PUESTOS.find((o) => o === d.origen);
  if (puesto) return { origen: puesto, mezcla: false };
  if (d.quotation_id != null) return { origen: 'eventos', mezcla: false };
  if (d.aloha_reserva_id) return { origen: 'cabanas', mezcla: false };
  if (d.turno_de_caja_id != null)
    return ladoDeLasLineas(
      Array.isArray(d.detalle) ? (d.detalle as Linea[]) : [],
    );
  return { origen: 'sin_origen', mezcla: false };
};

/** El origen de cada uno de `docs`: el suyo o, en una nota, el de lo que
 *  modifica (subiendo la cadena mientras esté en `docs`). */
export const origenesDe = (
  docs: readonly DocumentoConOrigen[],
): Map<number, ConOrigen> => {
  const porId = new Map(docs.map((d) => [d.id, d]));
  const salida = new Map<number, ConOrigen>();
  for (const d of docs) {
    let raiz = d;
    const vistos = new Set<number>([d.id]);
    while (raiz.modifica_id != null) {
      const arriba = porId.get(raiz.modifica_id);
      if (!arriba || vistos.has(arriba.id)) break;
      vistos.add(arriba.id);
      raiz = arriba;
    }
    salida.set(d.id, propio(raiz));
  }
  return salida;
};
