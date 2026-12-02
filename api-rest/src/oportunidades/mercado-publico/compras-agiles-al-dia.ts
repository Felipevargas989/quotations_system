import { cierreCambio, fechaChileAIso } from './mapeo';
import type { CompraAgilListada } from './tipos';

// LAS COMPRAS ÁGILES QUE YA CONOCEMOS, AL DÍA (decisión 150 del doc 17,
// 01-12). Felipe, con la Navidad del Hospital de Bulnes (1057706-6-COT26) y
// el paseo del Cementerio de Concepción (1295444-47-COT26): en Eventia
// seguían «Publicada» y con su primer cierre, cuando una estaba cancelada y
// la otra adjudicada. Eventia guardaba una compra ágil una vez y no la
// volvía a mirar: ni si movían el cierre (un segundo llamado) ni en qué
// terminaba.
// Dos caminos: (1) la lista del radar, cada corrida: si una que ya está en
// la base trae otro cierre u otro estado, se pone al día; (2) al cerrar,
// el detalle que se pide una vez al día (cotizantes y resultados) trae el
// estado y el cierre de ese momento.

type Conocido = { fecha_cierre: string | null; estado: string | null };

/** Una compra que ya terminó: su cierre no se mueve. Mercado Público sigue
 *  anotando la fecha de un posible segundo llamado en una cancelada, y el
 *  02-12 la Navidad del Hospital de Bulnes (1057706-6-COT26) quedó
 *  «Cancelada» con el cierre en el 3-12, como si siguiera abierta. */
export const TERMINADA =
  /cancelad|desiert|seleccionad|adjudicad|revocad|cerrad|emitida|suspendid|recepci/i;

const texto = (v: unknown): string | null =>
  typeof v === 'string' && v.trim() ? v.trim() : null;

/** El estado y el cierre que trae un detalle (o un ítem de la lista) de
 *  Mercado Público. */
export const loQueDiceHoy = (
  d: Record<string, unknown> | CompraAgilListada | null | undefined,
): { estado: string | null; fecha_cierre: string | null } => {
  const estado = (d?.estado ?? null) as { glosa?: unknown } | null;
  const fechas = (d?.fechas ?? null) as Record<string, unknown> | null;
  const glosa = texto(estado?.glosa);
  return {
    estado: glosa,
    // Terminada, el cierre queda como estaba.
    fecha_cierre:
      glosa && TERMINADA.test(glosa)
        ? null
        : fechaChileAIso(texto(fechas?.fecha_cierre)),
  };
};

export type PuestaAlDia = {
  codigo: string;
  fecha_cierre: string | null;
  /** Solo si cambió; null deja el que estaba. */
  estado: string | null;
  cambios: Array<{
    codigo: string;
    tipo: 'fecha_cierre' | 'estado';
    antes: unknown;
    despues: unknown;
  }>;
};

/** Qué hay que poner al día en las compras ágiles de la lista que ya
 *  estaban en la base: las que cambiaron de cierre o de estado. */
export const puestasAlDia = (
  items: CompraAgilListada[],
  conocidos: Map<string, Conocido>,
): PuestaAlDia[] => {
  const r: PuestaAlDia[] = [];
  for (const item of items) {
    const codigo = texto(item.codigo);
    const guardado = codigo ? conocidos.get(codigo) : undefined;
    if (!codigo || !guardado) continue;
    const hoy = loQueDiceHoy(item);
    const terminada = TERMINADA.test(hoy.estado ?? guardado.estado ?? '');
    const cierreMovido =
      !terminada &&
      hoy.fecha_cierre !== null &&
      cierreCambio(guardado.fecha_cierre, hoy.fecha_cierre);
    const otroEstado = hoy.estado !== null && hoy.estado !== guardado.estado;
    if (!cierreMovido && !otroEstado) continue;
    r.push({
      codigo,
      fecha_cierre: cierreMovido ? hoy.fecha_cierre : guardado.fecha_cierre,
      estado: otroEstado ? hoy.estado : null,
      cambios: [
        ...(cierreMovido
          ? [
              {
                codigo,
                tipo: 'fecha_cierre' as const,
                antes: { fecha_cierre: guardado.fecha_cierre },
                despues: { fecha_cierre: hoy.fecha_cierre },
              },
            ]
          : []),
        ...(otroEstado
          ? [
              {
                codigo,
                tipo: 'estado' as const,
                antes: { estado: guardado.estado },
                despues: { estado: hoy.estado },
              },
            ]
          : []),
      ],
    });
  }
  return r;
};
