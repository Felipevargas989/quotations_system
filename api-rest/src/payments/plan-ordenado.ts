/**
 * LA VARITA «ORDENAR PAGOS» (Felipe, 10-12-2026; doc 14 §Ordenar pagos).
 *
 * Varias personas cargan pagos y una transferencia queda repartida entre
 * cuotas: con cuotas de $1.271.219, $949.718 y $305.763 y dos
 * transferencias de $1.376.000 y $1.028.000, la cuota 2 queda pagada con
 * dos piezas ($104.781 + $844.937) y la 3 a medio pagar. La varita lo
 * ordena: una cuota por cada pago real y, después, el saldo de cada cuota
 * que sigue por cobrar, con su fecha. El total no cambia.
 *
 * La regla, pura (el servicio la ejecuta):
 *  - un PAGO REAL son las piezas que comparten `pago_grupo` (migración 118):
 *    su monto es la suma, su fecha la de sus piezas, su medio y su
 *    comprobante los de la primera. Van por fecha y, a igual fecha, por
 *    cuándo se registraron: el mismo orden de `planDeLlenado`;
 *  - las cuotas «pagadas por fuera» (sistema viejo) no se tocan y quedan
 *    primero;
 *  - una cuota por pago: monto = el pago, vence el día del pago, comentario
 *    «Pago N · <medio>», pagada;
 *  - por cada cuota del plan que, tras el llenado (regla 1 del doc 14),
 *    tiene saldo, una cuota por ese SALDO que conserva su fecha, su
 *    comentario y su nota (Felipe: no se funden, para el flujo de caja),
 *    salvo la que quedó a medias: lo que le faltó se junta con la que
 *    sigue (`juntarLaDiferencia`, caso 798, 11-12-2026);
 *  - todo suma AL PESO el total de la cotización y nunca hay una cuota en
 *    $0.
 * Esta regla ordena con las piezas que recibe: el servicio le pasa las ya
 * corregidas al comprobante (`transferencias-reales.ts`, regla 4).
 *
 * Con `tope` (caso 353, pagaron de más): las cuotas nunca pasan del total;
 * el pago que cruza el tope se queda con lo que cabe y lo que sobra queda
 * en esa misma cuota, junto a los pagos que ya no caben (`cuotaDelPago`).
 *
 * «Ya ordenado»: con los pagos en su orden, el pago k ocupa la cuota viva k
 * entera —sus piezas están todas ahí, ninguna pieza de otro pago la toca y
 * la cuota vale exactamente el pago— y las cuotas que siguen no tienen
 * ninguna pieza. Es justo lo que deja la varita: aplicarla dos veces no
 * cambia nada.
 */
import { createHash } from 'crypto';
import { diaDe, estaVencida, pesos } from './cuotas-que-se-llenan';

export interface CuotaParaOrdenar {
  readonly id: string;
  readonly payment_number: number;
  readonly amount: number | string;
  readonly due_date: string | Date | null;
  readonly status: string;
  readonly payment_type?: string | null;
  readonly notes?: string | null;
  readonly pagadaPorFuera?: boolean;
}

export interface PiezaParaOrdenar {
  readonly id: number;
  readonly payment_id: string | null;
  readonly amount: number | string;
  readonly pago_grupo: string;
  readonly transaction_date: string | null;
  readonly created_at: string | null;
  readonly payment_method?: string | null;
  readonly notes?: string | null;
  readonly receipt_photo_url?: string | null;
}

export interface PagoReal {
  /** 1, 2, 3… en el orden de los pagos. */
  numero: number;
  grupo: string;
  monto: number;
  /** AAAA-MM-DD. */
  fecha: string;
  creado: string;
  medio: string | null;
  nota: string | null;
  comprobante: string | null;
  /** La pieza que queda (la primera que se registró). */
  pieza: number;
  /** Las demás piezas del pago: se juntan en la primera. */
  sobran: number[];
}

export type TipoDeCuota = 'por_fuera' | 'pago' | 'saldo';

export interface CuotaOrdenada {
  tipo: TipoDeCuota;
  /** La fila que se reutiliza; null = una cuota nueva. */
  id: string | null;
  payment_number: number;
  amount: number;
  due_date: string;
  payment_type: string;
  notes: string | null;
  status: 'pagado' | 'pendiente' | 'vencido';
  /** De qué pago es (solo las de tipo «pago»). */
  grupo?: string;
}

export type PlanOrdenado =
  | {
      readonly ok: true;
      readonly yaOrdenado: boolean;
      readonly pagos: PagoReal[];
      readonly cuotas: CuotaOrdenada[];
      /** Las filas de hoy que sobran: se borran al final. */
      readonly borrar: string[];
      readonly total: number;
      /** Lo pagado por sobre lo que suman las cuotas por cobrar (solo con
       *  `tope`; si no, 0). Queda en la cuota del último pago que cabe. */
      readonly sobrante: number;
      /** La cuota de cada pago, por el grupo del pago que la define: un
       *  pago que ya no cabe va a la cuota del último que cupo. */
      readonly cuotaDelPago: Readonly<Record<string, string>>;
    }
  | { readonly ok: false; readonly motivo: string };

const clp = (n: number) => `$${n.toLocaleString('es-CL')}`;
const suma = (xs: number[]) => xs.reduce((s, x) => s + x, 0);

/** Los pagos reales: las piezas agrupadas por `pago_grupo`, en el orden de
 *  `planDeLlenado` (fecha, cuándo se registró, id). */
export function pagosReales(
  piezas: readonly PiezaParaOrdenar[],
): Omit<PagoReal, 'numero'>[] {
  const grupos = new Map<string, PiezaParaOrdenar[]>();
  for (const p of piezas) {
    const g = grupos.get(p.pago_grupo) ?? [];
    g.push(p);
    grupos.set(p.pago_grupo, g);
  }
  const pagos = [...grupos.entries()].map(([grupo, g]) => {
    const fecha = g.map((p) => p.transaction_date ?? '').sort()[0];
    const creado = g.map((p) => p.created_at ?? '').sort()[0];
    // La primera pieza: la que se registró antes (a igual hora, la de id
    // menor). Es la que queda al juntar el pago.
    const enOrden = [...g].sort(
      (a, b) =>
        (a.created_at ?? '').localeCompare(b.created_at ?? '') || a.id - b.id,
    );
    const primera = enOrden[0];
    return {
      grupo,
      monto: suma(g.map((p) => pesos(p.amount))),
      fecha: diaDe(fecha || null) || diaDe(creado || null),
      creado,
      medio: primera.payment_method?.trim() || null,
      nota: primera.notes ?? null,
      comprobante:
        enOrden.map((p) => p.receipt_photo_url).find((u) => !!u) ?? null,
      pieza: primera.id,
      sobran: enOrden.slice(1).map((p) => p.id),
      _orden: { fecha, creado, id: Math.min(...g.map((p) => p.id)) },
    };
  });
  pagos.sort((a, b) => {
    const x = a._orden;
    const y = b._orden;
    if (x.fecha !== y.fecha) return x.fecha < y.fecha ? -1 : 1;
    if (x.creado !== y.creado) return x.creado < y.creado ? -1 : 1;
    return x.id - y.id;
  });
  return pagos.map((p) => {
    const { _orden, ...resto } = p;
    void _orden;
    return resto;
  });
}

/**
 * LA DIFERENCIA SE JUNTA (Felipe, 11-12-2026, caso 798): la cuota que el
 * pago cubrió a medias no queda como una cuota chica; lo que le faltó se
 * suma a la primera cuota pendiente que sigue, que conserva su fecha, su
 * comentario y su fila. Las demás pendientes no se tocan. Sin cuota que
 * siga, ese saldo queda solo, con la fecha de su cuota (la última del plan
 * acordado). Sin umbral: siempre se junta. Modifica `saldos`.
 *
 * El 798: cuotas de $205.800 (11-12) y $480.200 (15-12) y un pago de
 * $200.000 → la cuota del pago y $486.000 que vence el 15-12, no $5.800 +
 * $480.200.
 */
function juntarLaDiferencia(montos: readonly number[], saldos: number[]) {
  const corta = saldos.findIndex((s, i) => s > 0 && s < montos[i]);
  if (corta < 0) return;
  const siguiente = saldos.findIndex((s, i) => i > corta && s > 0);
  if (siguiente < 0) return;
  saldos[siguiente] += saldos[corta];
  saldos[corta] = 0;
}

/** «Pago 2 · Transferencia»; sin medio, «Pago 2». */
export const comentarioDelPago = (numero: number, medio: string | null) =>
  medio ? `Pago ${numero} · ${medio}` : `Pago ${numero}`;

export function planOrdenado(
  cuotas: readonly CuotaParaOrdenar[],
  piezas: readonly PiezaParaOrdenar[],
  totalCrudo: number | string | null | undefined,
  hoy: string,
  opciones: {
    /** Pagaron de más (Felipe, 10-12-2026, caso 353): las cuotas nunca
     *  pasan del total y lo que sobra queda en la cuota del último pago
     *  que cabe; la varita propone qué hacer con eso. Sin `tope`, pagar de
     *  más frena como siempre. */
    tope?: boolean;
  } = {},
): PlanOrdenado {
  const total = pesos(totalCrudo);
  const enOrden = [...cuotas].sort(
    (a, b) => a.payment_number - b.payment_number,
  );
  const porFuera = enOrden.filter((c) => c.pagadaPorFuera);
  const vivas = enOrden.filter((c) => !c.pagadaPorFuera);

  if (piezas.some((p) => !p.payment_id)) {
    return {
      ok: false,
      motivo:
        'Hay un pago registrado sin cuota: no se puede ordenar solo. Revísalo con el equipo.',
    };
  }
  const pagos = pagosReales(piezas).map((p, i) => ({ ...p, numero: i + 1 }));
  if (pagos.length === 0) {
    return { ok: false, motivo: 'Este evento no tiene pagos registrados.' };
  }
  const enCero = pagos.find((p) => p.monto <= 0);
  if (enCero) {
    return {
      ok: false,
      motivo: `Hay un registro de pago de $0 (${enCero.fecha}): bórralo o corrígelo antes de ordenar.`,
    };
  }

  // Regla 1 del doc 14: lo pagado llena las cuotas vivas desde la primera.
  const montos = vivas.map((c) => pesos(c.amount));
  const pagado = suma(pagos.map((p) => p.monto));
  const conFuera = suma(porFuera.map((c) => pesos(c.amount)));
  const planActual = conFuera + suma(montos);
  // El portero (caso 501): el plan de hoy tiene que sumar el total, o algo
  // quedó a medias y no se ordena a ciegas.
  if (planActual !== total) {
    return {
      ok: false,
      motivo: `Las cuotas suman ${clp(planActual)} y la cotización vale ${clp(total)}: arregla el plan antes de ordenar (si el total cambió hace poco, recarga la página).`,
    };
  }
  const cabeEnElPlan = suma(montos);
  const sobrante = Math.max(0, pagado - cabeEnElPlan);
  if (sobrante > 0 && (!opciones.tope || cabeEnElPlan <= 0)) {
    return {
      ok: false,
      motivo: `Lo pagado (${clp(pagado)}) supera lo que suman las cuotas por cobrar (${clp(suma(montos))}): revisa los pagos antes de ordenar.`,
    };
  }
  let resto = pagado - sobrante;
  const saldos = montos.map((m) => {
    const cubre = Math.min(m, resto);
    resto -= cubre;
    return m - cubre;
  });
  juntarLaDiferencia(montos, saldos);

  // Las filas que se reutilizan: las cuotas con saldo conservan la suya
  // (los avisos del móvil deduplican por id de cuota y los comprobantes del
  // portal cuelgan de ella); las demás vivas, en su orden, pasan a ser las
  // cuotas de los pagos; si no alcanzan, nacen cuotas nuevas.
  const libres = vivas.filter((_, i) => saldos[i] <= 0).map((c) => c.id);

  const nuevas: CuotaOrdenada[] = [];
  for (const c of porFuera) {
    nuevas.push({
      tipo: 'por_fuera',
      id: c.id,
      payment_number: 0,
      amount: pesos(c.amount),
      due_date: diaDe(c.due_date),
      payment_type: c.payment_type ?? '',
      notes: c.notes ?? null,
      status: 'pagado',
    });
  }
  // Cada pago, su cuota, hasta donde cabe; el que cruza el tope se queda
  // con lo que cabe y los que vienen después van a esa misma cuota.
  const cuotaDelPago: Record<string, string> = {};
  let cabe = cabeEnElPlan;
  let ultima = '';
  for (const p of pagos) {
    if (cabe <= 0) {
      cuotaDelPago[p.grupo] = ultima;
      continue;
    }
    const monto = Math.min(p.monto, cabe);
    cabe -= monto;
    cuotaDelPago[p.grupo] = p.grupo;
    ultima = p.grupo;
    nuevas.push({
      tipo: 'pago',
      id: libres.shift() ?? null,
      payment_number: 0,
      amount: monto,
      due_date: p.fecha,
      payment_type: comentarioDelPago(p.numero, p.medio),
      notes: null,
      status: 'pagado',
      grupo: p.grupo,
    });
  }
  vivas.forEach((c, i) => {
    if (saldos[i] <= 0) return;
    nuevas.push({
      tipo: 'saldo',
      id: c.id,
      payment_number: 0,
      amount: saldos[i],
      due_date: diaDe(c.due_date),
      payment_type: c.payment_type ?? '',
      notes: c.notes ?? null,
      status: estaVencida(c.due_date, hoy) ? 'vencido' : 'pendiente',
    });
  });
  nuevas.forEach((c, i) => (c.payment_number = i + 1));

  // El portero, otra vez, sobre lo nuevo.
  const sumaNueva = suma(nuevas.map((c) => c.amount));
  if (sumaNueva !== total || nuevas.some((c) => c.amount <= 0)) {
    return {
      ok: false,
      motivo: `El orden no cuadra (${clp(sumaNueva)} contra ${clp(total)}): no se ordena.`,
    };
  }

  return {
    ok: true,
    yaOrdenado: estaOrdenado(
      porFuera,
      vivas,
      piezas,
      nuevas.filter((c) => c.tipo === 'pago'),
      pagos,
      cuotaDelPago,
      enOrden,
    ),
    pagos,
    cuotas: nuevas,
    borrar: libres,
    total,
    sobrante,
    cuotaDelPago,
  };
}

/** «Ya ordenado» (ver la cabecera). */
function estaOrdenado(
  porFuera: readonly CuotaParaOrdenar[],
  vivas: readonly CuotaParaOrdenar[],
  piezas: readonly PiezaParaOrdenar[],
  cuotasDePago: readonly CuotaOrdenada[],
  pagos: readonly PagoReal[],
  cuotaDelPago: Readonly<Record<string, string>>,
  enOrden: readonly CuotaParaOrdenar[],
): boolean {
  // Las «pagadas por fuera» van primero.
  if (enOrden.slice(0, porFuera.length).some((c) => !c.pagadaPorFuera)) {
    return false;
  }
  if (vivas.length < cuotasDePago.length) return false;
  return vivas.every((c, k) => {
    const suyas = piezas.filter((p) => p.payment_id === c.id);
    const cuota = cuotasDePago[k];
    if (!cuota) return suyas.length === 0;
    // Los pagos de esta cuota: el suyo y los que ya no cabían (caso 353).
    const grupos = new Set(
      pagos
        .filter((p) => cuotaDelPago[p.grupo] === cuota.grupo)
        .map((p) => p.grupo),
    );
    return (
      pesos(c.amount) === cuota.amount &&
      suyas.length > 0 &&
      suyas.every((p) => grupos.has(p.pago_grupo)) &&
      piezas
        .filter((p) => grupos.has(p.pago_grupo))
        .every((p) => p.payment_id === c.id)
    );
  });
}

/**
 * La huella del plan: si cambió una cuota o una pieza entre proponer y
 * aplicar, cambia la huella y la varita pide volver a apretarse (409).
 */
export function huellaDelPlan(
  cuotas: readonly CuotaParaOrdenar[],
  piezas: readonly PiezaParaOrdenar[],
  totalCrudo: number | string | null | undefined,
): string {
  const datos = {
    total: pesos(totalCrudo),
    cuotas: [...cuotas]
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((c) => [
        c.id,
        c.payment_number,
        pesos(c.amount),
        diaDe(c.due_date),
        c.status,
        c.payment_type ?? '',
        c.notes ?? '',
      ]),
    piezas: [...piezas]
      .sort((a, b) => a.id - b.id)
      .map((p) => [
        p.id,
        p.payment_id,
        pesos(p.amount),
        p.pago_grupo,
        p.transaction_date ?? '',
      ]),
  };
  return createHash('sha256')
    .update(JSON.stringify(datos))
    .digest('hex')
    .slice(0, 32);
}

/** Cómo calza el comprobante de un pago con lo cargado. */
export type EstadoDelComprobante =
  | 'calza'
  | 'no_calza'
  | 'sin_comprobante'
  | 'sin_leer';

export interface LeidoDelComprobante {
  /** false: no parece un comprobante de pago. */
  es_comprobante: boolean;
  monto: number | null;
  fecha: string | null;
  /** El archivo no se pudo descargar (no está, o la ruta no sirve):
   *  volver a apretar la varita no lo arregla; hay que cargarlo de nuevo.
   *  Falla del 496 (11-12-2026). Nunca se guarda en la caché. */
  noSeAbre?: boolean;
  /** El número de operación (caso 486, migración 248): vacío si no se lee;
   *  nulo o ausente, si se leyó antes de pedirlo. */
  operacion?: string | null;
  hora?: string | null;
}

const ddmm = (dia: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(dia) ? dia.split('-').reverse().join('-') : dia;

/**
 * La IA solo REVISA: compara el monto y la fecha leídos con los cargados.
 * Lo que no calza va como aviso; la varita ordena igual con lo cargado.
 * `leido`: undefined = no se alcanzó a leer (o falló).
 */
export function revisarComprobante(
  pago: Pick<PagoReal, 'numero' | 'monto' | 'fecha' | 'comprobante'>,
  leido: LeidoDelComprobante | undefined,
): { estado: EstadoDelComprobante; aviso: string | null } {
  if (!pago.comprobante) {
    return {
      estado: 'sin_comprobante',
      aviso: `Pago ${pago.numero}: no tiene comprobante.`,
    };
  }
  if (leido?.noSeAbre) {
    return {
      estado: 'sin_comprobante',
      aviso: `Pago ${pago.numero}: su comprobante no se puede abrir (el archivo no está). Cárgalo de nuevo con «Rectificar».`,
    };
  }
  if (!leido) {
    return {
      estado: 'sin_leer',
      aviso: `Pago ${pago.numero}: no alcancé a leer su comprobante; vuelve a apretar la varita para leerlo.`,
    };
  }
  if (!leido.es_comprobante) {
    return {
      estado: 'no_calza',
      aviso: `Pago ${pago.numero}: el archivo no parece un comprobante de pago.`,
    };
  }
  const diferencias: string[] = [];
  if (leido.monto !== null && leido.monto !== pago.monto) {
    diferencias.push(
      `el comprobante dice ${clp(leido.monto)} y está cargado ${clp(pago.monto)}`,
    );
  }
  if (leido.fecha !== null && leido.fecha !== pago.fecha) {
    diferencias.push(
      `el comprobante es del ${ddmm(leido.fecha)} y está cargado el ${ddmm(pago.fecha)}`,
    );
  }
  if (leido.monto === null && leido.fecha === null) {
    return {
      estado: 'no_calza',
      aviso: `Pago ${pago.numero}: no se leyó ni el monto ni la fecha del comprobante.`,
    };
  }
  if (diferencias.length > 0) {
    return {
      estado: 'no_calza',
      aviso: `Pago ${pago.numero}: ${diferencias.join(' y ')}. Se ordena con lo cargado: corrígelo antes si hace falta.`,
    };
  }
  return { estado: 'calza', aviso: null };
}
