/**
 * LA CUENTA DE LAS PULSERAS (doc 19 §9.49). Pura: no lee la base.
 *
 * Felipe, 16-11-2026: *"llevar un control de stock para saber que lo que se
 * ha vendido es lo que se ha cobrado"*.
 *
 * - Entregadas: lo que se le pasó a recepción (`entregas_de_pulseras`).
 * - Vendidas: una pulsera por cada unidad de un ítem con «Usa pulsera» en
 *   cada solicitud de recepción, en cualquier estado: la rechazada también
 *   (la venta no depende del documento, §9.45 y §9.46). Se cuenta la
 *   solicitud y no su documento, así nada se cuenta dos veces.
 * - Lo emitido directo por operaciones o el administrador en «Nuevo DTE»
 *   (sin solicitud: no tiene turno) también descuenta (Felipe, 16-11: *"si
 *   que se descuente"*), una vez, y entra al turno que cierra después de
 *   su emisión. Lo decide UNA función: `descuentaDeRecepcion`.
 * - El control parte con la primera entrega: lo vendido antes no cuenta.
 * - En cada cierre con conteo: deberían quedar = lo contado en el cierre
 *   anterior + lo entregado desde entonces − lo vendido desde entonces. La
 *   diferencia es contadas − deberían (negativa: faltan). Un cierre sin
 *   conteo (nulo, no cero) no corta: lo suyo pasa al siguiente.
 * - Arriba: entregadas − vendidas = deberían quedar ahora; contadas es el
 *   último conteo, y su diferencia la de ese cierre contra todo lo de antes
 *   (la suma de las diferencias de cada cierre, si nunca faltó pulsera).
 * - NUNCA EN NEGATIVO (§9.88; Felipe, 22-12-2026: *"si hoy día entregué 100,
 *   el chequeo debería partir de las 100 que entregué ahora"*): lo vendido
 *   de más es gente que entró sin pulsera. Se anota aparte (`sin_pulsera`)
 *   y la entrega siguiente parte de cero. Si quedaban, se suman.
 */

export interface EntregaDePulseras {
  id: number;
  cantidad: number;
  created_at: string;
  entregada_por_nombre: string;
}

export interface TurnoConPulseras {
  id: number;
  abierta_en: string;
  cerrada_en: string | null;
  abierta_por_nombre: string;
  cerrada_por_nombre: string | null;
  pulseras_contadas: number | null;
}

export interface VentaConPulseras {
  /** Una solicitud de recepción, o un documento emitido directo. */
  origen: 'solicitud' | 'directa';
  turno_de_caja_id: number | null;
  created_at: string;
  pulseras: number;
}

export interface CierreConPulseras {
  id: number;
  abierta_en: string;
  cerrada_en: string | null;
  abierta_por_nombre: string;
  cerrada_por_nombre: string | null;
  entregadas: number;
  vendidas: number;
  deberian: number | null;
  contadas: number | null;
  diferencia: number | null;
  /** Las que se vendieron sin haber pulsera desde el conteo anterior;
   *  nulo si ese cierre no contó. */
  sin_pulsera: number | null;
}

export interface CuentaDePulseras {
  entregadas: number;
  vendidas: number;
  /** Nunca negativo (§9.88). */
  deberian_quedar: number;
  /** Las vendidas sin haber pulsera, en total: entregadas + estas −
   *  vendidas = deberían quedar. */
  sin_pulsera: number;
  /** Por entrega (su id), las que había en contra y esa entrega cerró. */
  sin_pulsera_al_entregar: Record<number, number>;
  contadas: number | null;
  contadas_en: string | null;
  diferencia: number | null;
  /** Las ventas directas (sin solicitud), para el movimiento. */
  ventas_directas: { created_at: string; pulseras: number }[];
  turnos: CierreConPulseras[];
}

/** LA función que decide si una venta descuenta del stock de recepción.
 *  Felipe, 16-11: la solicitud y lo emitido directo, las dos. */
export const descuentaDeRecepcion = (v: Pick<VentaConPulseras, 'origen'>) =>
  v.origen === 'solicitud' || v.origen === 'directa';

/** Las pulseras de un documento o solicitud: la cantidad de cada línea de
 *  un ítem con «Usa pulsera». Una unidad = una pulsera. */
export const pulserasDe = (
  detalle: { cantidad?: number | null; tarifario_id?: number | null }[] | null,
  conPulsera: Set<number>,
) =>
  (detalle ?? []).reduce(
    (s, l) =>
      l.tarifario_id != null && conPulsera.has(Number(l.tarifario_id))
        ? s + Math.max(0, Number(l.cantidad ?? 0))
        : s,
    0,
  );

const ms = (iso: string) => Date.parse(iso);

/** Un saldo que no se arrastra en negativo (§9.88): lo que falta al llegar
 *  una entrega, o al contar, queda como «sin pulsera». */
class Saldo {
  private saldo = 0;
  private cerradas = 0;

  get quedan() {
    return Math.max(0, this.saldo);
  }

  get sinPulsera() {
    return this.cerradas + Math.max(0, -this.saldo);
  }

  vender(n: number) {
    this.saldo -= n;
  }

  /** Devuelve las que había en contra. */
  entregar(n: number) {
    const enContra = Math.max(0, -this.saldo);
    this.cerradas += enContra;
    this.saldo = this.quedan + n;
    return enContra;
  }

  contar(n: number) {
    this.saldo = n;
    this.cerradas = 0;
  }
}

export const contarPulseras = (
  entregas: EntregaDePulseras[],
  turnos: TurnoConPulseras[],
  ventas: VentaConPulseras[],
): CuentaDePulseras => {
  const vacia: CuentaDePulseras = {
    entregadas: 0,
    vendidas: 0,
    deberian_quedar: 0,
    sin_pulsera: 0,
    sin_pulsera_al_entregar: {},
    contadas: null,
    contadas_en: null,
    diferencia: null,
    ventas_directas: [],
    turnos: [],
  };
  if (!entregas.length) return vacia;
  const ordenadas = [...entregas].sort(
    (a, b) => ms(a.created_at) - ms(b.created_at) || a.id - b.id,
  );
  const inicio = ms(ordenadas[0].created_at);
  const cerradosAntes = (t: TurnoConPulseras) =>
    t.cerrada_en != null && ms(t.cerrada_en) < inicio;
  const enOrden = [...turnos]
    .filter((t) => !cerradosAntes(t))
    .sort((a, b) => ms(a.abierta_en) - ms(b.abierta_en) || a.id - b.id);

  const delControl = ventas.filter((v) => ms(v.created_at) >= inicio);
  const descontadas = delControl.filter(descuentaDeRecepcion);

  // A qué turno va cada venta: la de recepción, al suyo; la directa (sin
  // turno), al primero que cierra después de su emisión (o al abierto).
  const turnoDe = (v: VentaConPulseras): number | null => {
    if (v.turno_de_caja_id != null) return v.turno_de_caja_id;
    const t = enOrden.find(
      (x) => x.cerrada_en == null || ms(x.cerrada_en) >= ms(v.created_at),
    );
    return t?.id ?? null;
  };
  const porTurno = new Map<number, VentaConPulseras[]>();
  for (const v of descontadas) {
    const id = turnoDe(v);
    if (id != null) porTurno.set(id, [...(porTurno.get(id) ?? []), v]);
  }

  // Dos saldos con la misma regla: el de arriba (todo lo entregado menos
  // todo lo vendido) y el de los cierres (parte de lo contado).
  const arriba = new Saldo();
  const cierre = new Saldo();
  const alEntregar = new Map<number, number>();
  const mover = (entran: EntregaDePulseras[], salen: VentaConPulseras[]) => {
    const pasos = [
      ...entran.map((e) => ({ en: ms(e.created_at), entrega: e, venta: 0 })),
      ...salen.map((v) => ({
        en: ms(v.created_at),
        entrega: null,
        venta: v.pulseras,
      })),
    ].sort((a, b) => a.en - b.en || (a.entrega ? 0 : 1) - (b.entrega ? 0 : 1));
    for (const p of pasos) {
      if (p.entrega) {
        cierre.entregar(p.entrega.cantidad);
        alEntregar.set(p.entrega.id, arriba.entregar(p.entrega.cantidad));
      } else {
        cierre.vender(p.venta);
        arriba.vender(p.venta);
      }
    }
  };

  let anterior = -Infinity;
  let ultimo: {
    contadas: number;
    en: string;
    diferencia: number;
  } | null = null;
  const filas: CierreConPulseras[] = [];
  const idsDeTurnos = new Set(enOrden.map((t) => t.id));
  for (const t of enOrden) {
    const hasta = t.cerrada_en == null ? Infinity : ms(t.cerrada_en);
    const entran = ordenadas.filter(
      (e) => ms(e.created_at) > anterior && ms(e.created_at) <= hasta,
    );
    const entregadas = entran.reduce((s, e) => s + e.cantidad, 0);
    const salen = porTurno.get(t.id) ?? [];
    const vendidas = salen.reduce((s, v) => s + v.pulseras, 0);
    mover(entran, salen);
    let deberian: number | null = null;
    let diferencia: number | null = null;
    let sinPulsera: number | null = null;
    if (t.cerrada_en != null && t.pulseras_contadas != null) {
      deberian = cierre.quedan;
      sinPulsera = cierre.sinPulsera;
      diferencia = t.pulseras_contadas - deberian;
      cierre.contar(t.pulseras_contadas);
      ultimo = {
        contadas: t.pulseras_contadas,
        en: t.cerrada_en,
        diferencia: t.pulseras_contadas - arriba.quedan,
      };
    }
    filas.push({
      id: t.id,
      abierta_en: t.abierta_en,
      cerrada_en: t.cerrada_en,
      abierta_por_nombre: t.abierta_por_nombre,
      cerrada_por_nombre: t.cerrada_por_nombre,
      entregadas,
      vendidas,
      deberian,
      contadas: t.pulseras_contadas,
      diferencia,
      sin_pulsera: sinPulsera,
    });
    anterior = hasta;
  }

  // Lo que no cayó en ningún turno (todavía no abre el siguiente).
  mover(
    ordenadas.filter((e) => !alEntregar.has(e.id)),
    descontadas.filter((v) => !idsDeTurnos.has(turnoDe(v) ?? -1)),
  );

  const entregadas = ordenadas.reduce((s, e) => s + e.cantidad, 0);
  const vendidas = descontadas.reduce((s, v) => s + v.pulseras, 0);
  return {
    entregadas,
    vendidas,
    deberian_quedar: arriba.quedan,
    sin_pulsera: arriba.sinPulsera,
    sin_pulsera_al_entregar: Object.fromEntries(alEntregar),
    contadas: ultimo?.contadas ?? null,
    contadas_en: ultimo?.en ?? null,
    diferencia: ultimo?.diferencia ?? null,
    ventas_directas: delControl
      .filter((v) => v.origen === 'directa')
      .map((v) => ({ created_at: v.created_at, pulseras: v.pulseras })),
    turnos: filas.reverse(),
  };
};
