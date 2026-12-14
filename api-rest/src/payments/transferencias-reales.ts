/**
 * LA VARITA ORDENA POR EL COMPROBANTE LEÍDO (Felipe, 10-12-2026, caso 210).
 *
 * El 210 (total $172.500) tenía una transferencia de $135.000 cargada en
 * dos registros ($131.250 y $3.750, el mismo archivo subido dos veces) y
 * otra de $37.500. La primera varita ordenaba con lo cargado y dejó tres
 * cuotas; lo real eran dos transferencias. Felipe: «esto tiene que leer las
 * imágenes. Si son 2 comprobantes, dejar 2 comprobantes en total».
 *
 * Las reglas que aprobó (maqueta del 10-12-2026):
 *  1. Una línea por transferencia REAL, y la transferencia real la define
 *     el comprobante leído (monto y fecha), no el registro cargado. Los
 *     pagos cuyos comprobantes dicen la misma transferencia y cuyo monto
 *     cargado suma justo lo leído se juntan en uno.
 *  2. Efectivo: sin comprobante, se ordena con lo cargado.
 *  3. Todo lo que no es efectivo (transferencia, tarjeta, cheque, otro)
 *     necesita su comprobante leído: si falta, no se pudo leer o no parece
 *     un comprobante, la varita NO ordena y dice cuáles faltan.
 *  4. El comprobante manda (Felipe, 10-12-2026, caso 353: «lo que dice el
 *     voucher es lo que recibimos y esto es un cruce justamente para validar
 *     que estamos anotando correctamente nuestros ingresos»): si UN pago
 *     está cargado por otro monto que el de su comprobante, la varita
 *     propone dejarlo en lo que dice el comprobante (`ajustes`). Cuando
 *     varios pagos dicen la misma transferencia y lo cargado no suma lo
 *     leído, no hay con qué saber cuál corregir: avisa y no ordena.
 *     La fecha no frena (Felipe, 10-12-2026, caso 413: «Sí, que ordene
 *     igual»): si el monto calza y solo difiere la fecha, sin tope de días,
 *     la línea queda con la fecha del comprobante y la propuesta lo avisa
 *     (`fechas`). La clave que agrupa sigue siendo monto Y fecha LEÍDOS:
 *     dos transferencias del mismo monto con comprobantes de días distintos
 *     nunca se juntan.
 *  5. Dos pagos distintos cuyos comprobantes dicen el mismo monto y la
 *     misma fecha, y cada uno está cargado por ese monto: pueden ser un
 *     pantallazo repetido o dos pagos iguales. Los distingue el número de
 *     operación leído (Felipe, 14-12-2026, caso 486: cuatro vouchers de dos
 *     montos, todos pagos distintos): con números distintos son pagos
 *     distintos y ordena; con el mismo, o sin poder leerlo, avisa y no
 *     ordena.
 *
 * La regla es pura: recibe los pagos reales (las piezas ya agrupadas por
 * `pago_grupo`) y lo leído de cada comprobante, y dice qué pagos se juntan
 * o qué falta para poder ordenar. El servicio la ejecuta.
 */
import type { LeidoDelComprobante, PagoReal } from './plan-ordenado';

export type PagoParaRevisar = Pick<
  PagoReal,
  'grupo' | 'monto' | 'fecha' | 'medio' | 'comprobante'
>;

export type TipoDePendiente =
  | 'sin_comprobante'
  | 'sin_leer'
  | 'no_es_comprobante'
  | 'ilegible'
  | 'no_calza'
  | 'gemelos';

export interface Pendiente {
  tipo: TipoDePendiente;
  /** Los pagos (grupos) a los que se refiere. */
  grupos: string[];
  /** Una línea para la persona, en castellano. */
  texto: string;
}

export interface Union {
  /** El pago que queda (el primero en el orden de los pagos). */
  destino: string;
  /** Los pagos que se juntan en él. */
  grupos: string[];
  monto: number;
  fecha: string;
}

/** Un pago (o una unión, por su destino) cuyo monto calza y cuya fecha
 *  cargada no es la del comprobante: la línea queda con la del comprobante. */
export interface FechaDelComprobante {
  /** El pago que queda: el destino de la unión o el pago solo. */
  grupo: string;
  /** Las fechas cargadas que difieren, sin repetir, en orden. */
  cargadas: string[];
  comprobante: string;
}

/** Un pago cargado por otro monto que el de su comprobante (regla 4): la
 *  varita lo deja en lo que dice el comprobante. */
export interface AjusteAlComprobante {
  grupo: string;
  cargado: number;
  comprobante: number;
}

export type RevisionPorComprobante =
  | {
      readonly ok: true;
      readonly uniones: Union[];
      readonly fechas: FechaDelComprobante[];
      readonly ajustes: AjusteAlComprobante[];
    }
  | { readonly ok: false; readonly pendientes: Pendiente[] };

const clp = (n: number) => `$${n.toLocaleString('es-CL')}`;
const ddmm = (dia: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(dia) ? dia.split('-').reverse().join('-') : dia;

/** Efectivo es el único medio que no necesita comprobante. */
export const esEfectivo = (medio: string | null | undefined) =>
  /efectivo/i.test(medio ?? '');

/** «Transferencia de $3.750 del 23-10-2025». */
const nombre = (p: PagoParaRevisar) =>
  `${p.medio || 'Pago'} de ${clp(p.monto)} del ${ddmm(p.fecha)}`;

/**
 * @param pagos los pagos reales, EN SU ORDEN (el de `pagosReales`).
 * @param leidoDe lo leído del comprobante de un pago; undefined = no se
 *   alcanzó a leer o la lectura falló.
 */
export function revisarPorComprobante(
  pagos: readonly PagoParaRevisar[],
  leidoDe: (p: PagoParaRevisar) => LeidoDelComprobante | undefined,
): RevisionPorComprobante {
  const pendientes: Pendiente[] = [];
  // Los pagos con comprobante leído, por la transferencia que dice.
  const porTransferencia = new Map<
    string,
    { monto: number; fecha: string; pagos: PagoParaRevisar[] }
  >();

  for (const p of pagos) {
    if (esEfectivo(p.medio)) continue; // regla 2
    if (!p.comprobante) {
      pendientes.push({
        tipo: 'sin_comprobante',
        grupos: [p.grupo],
        texto: `${nombre(p)}: no tiene comprobante. Cárgalo con «Rectificar» en ese pago.`,
      });
      continue;
    }
    const leido = leidoDe(p);
    if (leido?.noSeAbre) {
      // Falla del 496: el archivo no está; apretar de nuevo no lo arregla.
      pendientes.push({
        tipo: 'sin_comprobante',
        grupos: [p.grupo],
        texto: `${nombre(p)}: su comprobante no se puede abrir (el archivo no está). Cárgalo de nuevo con «Rectificar» en ese pago.`,
      });
      continue;
    }
    if (!leido) {
      pendientes.push({
        tipo: 'sin_leer',
        grupos: [p.grupo],
        texto: `${nombre(p)}: no alcancé a leer su comprobante. Vuelve a apretar la varita.`,
      });
      continue;
    }
    if (!leido.es_comprobante) {
      pendientes.push({
        tipo: 'no_es_comprobante',
        grupos: [p.grupo],
        texto: `${nombre(p)}: el archivo no parece un comprobante de pago. Carga el correcto con «Rectificar».`,
      });
      continue;
    }
    if (leido.monto === null || leido.fecha === null) {
      pendientes.push({
        tipo: 'ilegible',
        grupos: [p.grupo],
        texto: `${nombre(p)}: no se lee ${leido.monto === null ? 'el monto' : 'la fecha'} en el comprobante. Carga uno donde se vea.`,
      });
      continue;
    }
    const clave = `${leido.monto}|${leido.fecha}`;
    const t = porTransferencia.get(clave) ?? {
      monto: leido.monto,
      fecha: leido.fecha,
      pagos: [],
    };
    t.pagos.push(p);
    porTransferencia.set(clave, t);
  }

  const uniones: Union[] = [];
  const fechas: FechaDelComprobante[] = [];
  const ajustes: AjusteAlComprobante[] = [];
  /** Si alguna fecha cargada no es la del comprobante, se anota. */
  const anotarFecha = (
    grupo: string,
    t: { fecha: string; pagos: PagoParaRevisar[] },
  ) => {
    const cargadas = [
      ...new Set(t.pagos.map((p) => p.fecha).filter((f) => f !== t.fecha)),
    ].sort();
    if (cargadas.length > 0)
      fechas.push({ grupo, cargadas, comprobante: t.fecha });
  };
  for (const t of porTransferencia.values()) {
    const cargado = t.pagos.reduce((s, p) => s + p.monto, 0);
    const dice = `el comprobante dice ${clp(t.monto)} del ${ddmm(t.fecha)}`;

    if (t.pagos.length === 1) {
      const [p] = t.pagos;
      anotarFecha(p.grupo, t);
      if (p.monto !== t.monto) {
        ajustes.push({
          grupo: p.grupo,
          cargado: p.monto,
          comprobante: t.monto,
        });
      }
      continue;
    }

    // Varios pagos con el mismo comprobante leído.
    if (cargado === t.monto) {
      anotarFecha(t.pagos[0].grupo, t);
      uniones.push({
        destino: t.pagos[0].grupo,
        grupos: t.pagos.map((p) => p.grupo),
        monto: t.monto,
        fecha: t.fecha,
      });
      continue;
    }
    const lista = t.pagos.map(nombre).join(' y ');
    if (t.pagos.every((p) => p.monto === t.monto)) {
      const g = gemelos(t.pagos.map((p) => leidoDe(p)));
      if (g === 'distintos') {
        for (const p of t.pagos)
          anotarFecha(p.grupo, { fecha: t.fecha, pagos: [p] });
        continue;
      }
      pendientes.push({
        tipo: 'gemelos',
        grupos: t.pagos.map((p) => p.grupo),
        texto:
          g === 'repetidos'
            ? `${lista}: hay comprobantes con el mismo número de operación, así que es un pago cargado más de una vez. Borra el repetido.`
            : `${lista}: los comprobantes parecen la misma transferencia (${clp(t.monto)} del ${ddmm(t.fecha)}) y no pude distinguirlos por su número de operación. Si fueron pagos distintos, carga en cada uno un comprobante donde se vea; si es uno solo, borra el repetido.`,
      });
      continue;
    }
    pendientes.push({
      tipo: 'no_calza',
      grupos: t.pagos.map((p) => p.grupo),
      texto: `${lista}: ${dice} y lo cargado suma ${clp(cargado)}. Corrige los pagos o sus comprobantes antes de ordenar.`,
    });
  }

  if (pendientes.length > 0) return { ok: false, pendientes };
  return { ok: true, uniones, fechas, ajustes };
}

/**
 * Pagos del mismo monto y día: ¿son el mismo? (regla 5, caso 486).
 *  - algún número de operación se repite: `repetidos`;
 *  - todos se leen y son distintos: `distintos`;
 *  - falta alguno, o dos números distintos traen la misma hora (lo más
 *    probable es un dígito mal leído del mismo voucher): `no_se_sabe`.
 */
function gemelos(
  leidos: readonly (LeidoDelComprobante | undefined)[],
): 'distintos' | 'repetidos' | 'no_se_sabe' {
  const numeros = leidos.map((l) => l?.operacion).filter((n) => !!n);
  if (new Set(numeros).size < numeros.length) return 'repetidos';
  if (numeros.length < leidos.length) return 'no_se_sabe';
  const horas = leidos.map((l) => l?.hora).filter((h) => !!h);
  return new Set(horas).size < horas.length ? 'no_se_sabe' : 'distintos';
}

/** Los comprobantes que dicen el mismo monto y día que otro y se leyeron sin
 *  pedir el número de operación (antes de la migración 248). */
export function mismoMontoYDiaSinOperacion(
  leidos: ReadonlyMap<string, LeidoDelComprobante>,
): string[] {
  const clave = (l: LeidoDelComprobante) =>
    l.es_comprobante && l.monto !== null && l.fecha !== null
      ? `${l.monto}|${l.fecha}`
      : null;
  const veces = new Map<string, number>();
  for (const l of leidos.values()) {
    const c = clave(l);
    if (c) veces.set(c, (veces.get(c) ?? 0) + 1);
  }
  return [...leidos]
    .filter(([, l]) => {
      const c = clave(l);
      return c !== null && veces.get(c)! > 1 && (l.operacion ?? null) === null;
    })
    .map(([ruta]) => ruta);
}

/** Las piezas con el `pago_grupo` de su unión: así `planOrdenado` junta
 *  en un pago lo que el comprobante dice que es una transferencia. */
export function juntarPorComprobante<T extends { pago_grupo: string }>(
  piezas: readonly T[],
  uniones: readonly Union[],
): T[] {
  const destino = new Map<string, string>();
  for (const u of uniones) {
    for (const g of u.grupos) destino.set(g, u.destino);
  }
  return piezas.map((p) =>
    destino.has(p.pago_grupo)
      ? { ...p, pago_grupo: destino.get(p.pago_grupo)! }
      : p,
  );
}

/**
 * Las piezas con el monto que dice el comprobante (regla 4): la diferencia
 * va a la primera pieza del pago, la misma que `pagosReales` deja al
 * juntarlo (la registrada antes; a igual hora, la de id menor). Así el pago
 * suma lo leído y `planOrdenado` lo ordena con ese monto; al aplicar, esa
 * pieza queda con el total del pago.
 */
export function ajustarAlComprobante<
  T extends {
    id: number;
    pago_grupo: string;
    amount: number | string;
    created_at: string | null;
  },
>(piezas: readonly T[], ajustes: readonly AjusteAlComprobante[]): T[] {
  if (ajustes.length === 0) return [...piezas];
  const diferencia = new Map(
    ajustes.map((a) => [a.grupo, a.comprobante - a.cargado]),
  );
  const primeraDe = new Map<string, number>();
  for (const g of diferencia.keys()) {
    const [primera] = piezas
      .filter((p) => p.pago_grupo === g)
      .sort(
        (a, b) =>
          (a.created_at ?? '').localeCompare(b.created_at ?? '') || a.id - b.id,
      );
    if (primera) primeraDe.set(g, primera.id);
  }
  return piezas.map((p) =>
    primeraDe.get(p.pago_grupo) === p.id
      ? {
          ...p,
          amount: Number(p.amount) + (diferencia.get(p.pago_grupo) ?? 0),
        }
      : p,
  );
}
