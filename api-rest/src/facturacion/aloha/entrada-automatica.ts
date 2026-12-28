import type { PagoDelConector } from 'src/aloha/conector/mcp';
import { medioDelMetodo } from 'src/aloha/pagos';
import { hoyEnChile } from '../../oportunidades/analisis/comun';
import type { MedioDePago } from '../facturas/pago-de-la-factura';

/**
 * LOS PAGOS DE ALOHA ENTRAN SOLOS A LA CAJA (doc 26 §7.5; Felipe,
 * 28-12-2026). Puro: dónde cae cada pago y qué pasa cuando lo anulan.
 *
 * La regla que manda: UNA CAJA CERRADA NO CAMBIA SOLA. Lo que llega tarde, o
 * se anula tarde, queda a la vista en ese cierre y lo decide quien revisa.
 * Y ningún peso cuenta dos veces: lo que recepción ya registró a mano no
 * vuelve a sumar cuando llega desde Aloha.
 */
export type Entrada =
  /** Suma en su turno. */
  | 'en_caja'
  /** Llegó con la caja cerrada: entra a la próxima que se abra. */
  | 'sin_caja'
  /** No suma hasta que quien revisa decida. */
  | 'por_revisar'
  /** Recepción ya lo había registrado a mano. */
  | 'ya_registrado'
  /** Es el mismo pago, anulado y vuelto a escribir: suma el primero. */
  | 'reemplaza'
  /** Quien revisa dijo que no sumaba. */
  | 'descartado'
  /** Pago web, canal u otra moneda: no pasa por la caja. */
  | 'fuera';

export type MotivoPorRevisar =
  /** Tiene fecha de una caja que ya se cerró. */
  | 'otro_dia'
  /** Con él, la reserva queda pagada de más. */
  | 'doble'
  /** Era de una caja que ya se aprobó. */
  | 'caja_aprobada'
  /** Se quitó el pago a mano que lo cubría, con la caja cerrada. */
  | 'manual_quitado';

/** Una fila de `pagos_de_aloha`, de cualquier origen. */
export interface PagoGuardado {
  id: number;
  pago_id: string;
  origen: 'aloha' | 'eventia';
  reserva_id: string;
  monto: number;
  metodo: string;
  medio: MedioDePago | 'tarjeta' | null;
  partes: { medio: MedioDePago; monto: number }[] | null;
  conceptos: { cantidad: number; precio: number; aparte?: boolean }[] | null;
  registrado_en: string;
  pagado_el: string | null;
  turno_de_caja_id: number | null;
  revertido_en: string | null;
  entrada: Entrada | null;
  motivo: MotivoPorRevisar | null;
  anulacion: 'pendiente' | 'aceptada' | 'descartada' | null;
}

export interface TurnoParaUbicar {
  id: number;
  abierta_en: string;
  cerrada_en: string | null;
  revisado_en: string | null;
}

export interface LoDeLaReserva {
  total: number;
  /** Lo que Aloha muestra pagado, con este pago adentro. */
  pagado: number;
  moneda: string;
}

export interface Lugar {
  entrada: Entrada;
  turno_de_caja_id: number | null;
  motivo: MotivoPorRevisar | null;
  medio: PagoGuardado['medio'];
}

const HORA = 3_600_000;
/** Un pago a mano de antes de prender la entrada automática solo cubre lo
 *  que llegue en este rato: el suyo ya pasó, y no se vio. */
const RATO = 36 * HORA;
const ms = (iso: string) => Date.parse(iso);
const dia = (iso: string) => hoyEnChile(new Date(iso));
const vivo = (p: PagoGuardado) => !p.revertido_en;

/** El efectivo y la tarjeta van juntos (recepción pudo partirlos distinto en
 *  Aloha y en Eventia); la transferencia, aparte: no se confunde con ellos. */
type Grupo = 'meson' | 'transferencia';
const grupoDe = (medio: PagoGuardado['medio']): Grupo =>
  medio === 'transferencia' ? 'transferencia' : 'meson';

/** Lo que recepción cobró a mano en ese grupo, sin lo comprado aparte, que
 *  no está en Aloha y se descuenta primero del mesón. */
const cobradoAMano = (p: PagoGuardado, grupo: Grupo) => {
  const aparte = (p.conceptos ?? [])
    .filter((c) => c.aparte)
    .reduce((s, c) => s + c.cantidad * c.precio, 0);
  const suma = (g: Grupo) =>
    (p.partes ?? [{ medio: p.medio, monto: p.monto }])
      .filter((x) => x.medio && grupoDe(x.medio) === g)
      .reduce((s, x) => s + x.monto, 0);
  const meson = suma('meson') - aparte;
  return Math.max(
    0,
    grupo === 'meson' ? meson : suma(grupo) + Math.min(0, meson),
  );
};

/** Lo registrado a mano, en ese grupo, que todavía no se reconoció en un
 *  pago de Aloha. */
export const sinReconocer = (
  suyos: PagoGuardado[],
  recibidoEn: string,
  desde: string,
  grupo: Grupo,
): number =>
  suyos
    .filter(
      (p) =>
        vivo(p) &&
        p.origen === 'eventia' &&
        (ms(p.registrado_en) >= ms(desde) ||
          ms(p.registrado_en) >= ms(recibidoEn) - RATO),
    )
    .reduce((s, p) => s + cobradoAMano(p, grupo), 0) -
  suyos
    .filter(
      (p) =>
        vivo(p) && p.entrada === 'ya_registrado' && grupoDe(p.medio) === grupo,
    )
    .reduce((s, p) => s + p.monto, 0);

/** El turno que estaba abierto en ese momento o, si no había, el siguiente. */
const turnoDe = (turnos: TurnoParaUbicar[], recibidoEn: string) =>
  [...turnos]
    .sort((a, b) => ms(a.abierta_en) - ms(b.abierta_en))
    .find((t) => !t.cerrada_en || ms(t.cerrada_en) >= ms(recibidoEn)) ?? null;

/** La caja donde cae por su hora y su día, sin mirar si está repetido. */
const caja = (
  p: Pick<PagoGuardado, 'registrado_en' | 'pagado_el'>,
  turnos: TurnoParaUbicar[],
): Omit<Lugar, 'medio'> => {
  const turno = turnoDe(turnos, p.registrado_en);
  // Con fecha de antes de que esa caja se abriera: es de una ya cerrada.
  const limite =
    turno && ms(turno.abierta_en) <= ms(p.registrado_en)
      ? dia(turno.abierta_en)
      : dia(p.registrado_en);
  const fecha = p.pagado_el;
  if (fecha && fecha < limite) {
    const suya = turnos.find(
      (t) =>
        t.cerrada_en &&
        t.id !== turno?.id &&
        dia(t.abierta_en) <= fecha &&
        fecha <= dia(t.cerrada_en),
    );
    if (suya)
      return {
        entrada: 'por_revisar',
        turno_de_caja_id: suya.id,
        motivo: 'otro_dia',
      };
  }
  if (!turno)
    return { entrada: 'sin_caja', turno_de_caja_id: null, motivo: null };
  if (turno.cerrada_en && turno.revisado_en)
    return {
      entrada: 'por_revisar',
      turno_de_caja_id: turno.id,
      motivo: 'caja_aprobada',
    };
  return { entrada: 'en_caja', turno_de_caja_id: turno.id, motivo: null };
};

const mismo = (
  a: Pick<PagoGuardado, 'reserva_id' | 'monto' | 'metodo'>,
  b: Pick<PagoGuardado, 'reserva_id' | 'monto' | 'metodo'>,
) =>
  a.reserva_id === b.reserva_id &&
  a.monto === b.monto &&
  medioDelMetodo(a.metodo) === medioDelMetodo(b.metodo);

type PagoNuevo = Pick<
  PagoGuardado,
  'reserva_id' | 'monto' | 'metodo' | 'registrado_en' | 'pagado_el'
>;

/** Aloha solo dice «tarjeta». Si es el mismo pago vuelto a escribir, el
 *  débito o crédito que ya se había marcado se mantiene. */
const medioDe = (p: PagoNuevo, suyos: PagoGuardado[]) => {
  const medio = medioDelMetodo(p.metodo);
  if (medio !== 'tarjeta') return medio;
  const marcado = suyos.find(
    (x) =>
      x.origen === 'aloha' &&
      x.revertido_en &&
      mismo(x, p) &&
      (x.medio === 'debito' || x.medio === 'credito'),
  );
  return marcado?.medio ?? medio;
};

/** Dónde cae un pago que recién llega. `suyos`: los demás de su reserva. */
export const ubicar = (
  p: PagoNuevo & Pick<PagoDelConector, 'moneda' | 'entra'>,
  suyos: PagoGuardado[],
  turnos: TurnoParaUbicar[],
  reserva: LoDeLaReserva | null,
  desde: string,
): Lugar => {
  const medio = medioDe(p, suyos);
  const sin = (entrada: Entrada): Lugar => ({
    entrada,
    turno_de_caja_id: null,
    motivo: null,
    medio,
  });
  if (!p.entra || p.moneda !== 'CLP' || p.monto <= 0 || !medio)
    return { ...sin('fuera'), medio: null };
  if (suyos.some((x) => x.anulacion === 'pendiente' && esReemplazo(x, p)))
    return sin('reemplaza');
  const lugar = caja(p, turnos);
  const pendiente = (g: Grupo) =>
    Math.max(0, sinReconocer(suyos, p.registrado_en, desde, g));
  if (pendiente(grupoDe(medio)) >= p.monto)
    return { ...lugar, medio, entrada: 'ya_registrado', motivo: null };
  // Pagada de más: el mismo pago escrito dos veces. Lo ya tardío conserva
  // su motivo, que dice más.
  const deMas =
    !!reserva &&
    reserva.moneda === 'CLP' &&
    reserva.total > 1 &&
    reserva.pagado + pendiente('meson') + pendiente('transferencia') >
      reserva.total + 1;
  if (deMas && lugar.entrada !== 'por_revisar')
    return {
      medio,
      entrada: 'por_revisar',
      turno_de_caja_id: lugar.turno_de_caja_id,
      motivo: 'doble',
    };
  return { ...lugar, medio };
};

/** ¿`nuevo` es `viejo`, anulado y vuelto a escribir? Con el mismo día: así
 *  la caja donde estaba el primero no cambia. */
const esReemplazo = (viejo: PagoGuardado, nuevo: PagoNuevo) =>
  viejo.origen === 'aloha' &&
  mismo(viejo, nuevo) &&
  (viejo.pagado_el ?? '') === (nuevo.pagado_el ?? '');

export type Cambio = Partial<
  Pick<
    PagoGuardado,
    'entrada' | 'motivo' | 'anulacion' | 'turno_de_caja_id' | 'medio'
  >
> & { revertir?: true };
export interface CambioDeFila {
  id: number;
  cambio: Cambio;
}

/** Qué cambia al anularse `p` en Aloha. `suyos`: los demás de la reserva. */
export const anular = (
  p: PagoGuardado,
  suyos: PagoGuardado[],
  turnos: TurnoParaUbicar[],
): CambioDeFila[] => {
  if (p.revertido_en || p.anulacion) return [];
  const quitar = { id: p.id, cambio: { revertir: true as const } };
  if (p.entrada === 'reemplaza') {
    // Anularon también el segundo: el primero vuelve a quedar en duda.
    const primero = suyos.find(
      (x) => vivo(x) && x.anulacion === 'descartada' && esReemplazo(x, p),
    );
    return [
      quitar,
      ...(primero
        ? [{ id: primero.id, cambio: { anulacion: 'pendiente' as const } }]
        : []),
    ];
  }
  const turno = turnos.find((t) => t.id === p.turno_de_caja_id);
  const cerrada = !turno || !!turno.cerrada_en;
  if (p.entrada !== 'en_caja' || !cerrada) return [quitar];
  // El segundo pudo llegar antes que el aviso de la anulación.
  const abierto = (id: number | null) =>
    turnos.some((t) => t.id === id && !t.cerrada_en);
  const segundo = suyos.find(
    (x) =>
      x.id !== p.id &&
      vivo(x) &&
      !x.anulacion &&
      esReemplazo(p, x) &&
      ms(x.registrado_en) > ms(p.registrado_en) &&
      (x.entrada === 'por_revisar' ||
        x.entrada === 'sin_caja' ||
        (x.entrada === 'en_caja' && abierto(x.turno_de_caja_id))),
  );
  return segundo
    ? [
        { id: p.id, cambio: { anulacion: 'descartada' } },
        {
          id: segundo.id,
          cambio: {
            entrada: 'reemplaza',
            turno_de_caja_id: null,
            motivo: null,
          },
        },
      ]
    : [{ id: p.id, cambio: { anulacion: 'pendiente' } }];
};

/**
 * Lo que se acomoda cuando cambia algo de la reserva: se quitó un pago a
 * mano (el de Aloha que cubría entra en su lugar) o se anuló el repetido (el
 * que esperaba por eso deja de esperar).
 */
export const reacomodar = (
  suyos: PagoGuardado[],
  turnos: TurnoParaUbicar[],
  reserva: LoDeLaReserva | null,
  desde: string,
): CambioDeFila[] => {
  const cambios: CambioDeFila[] = [];
  let filas = suyos.filter(vivo);
  const porMover = filas
    .filter(
      (p) =>
        p.origen === 'aloha' &&
        (p.entrada === 'ya_registrado' ||
          (p.entrada === 'por_revisar' && p.motivo === 'doble')),
    )
    .sort((a, b) => ms(a.registrado_en) - ms(b.registrado_en));
  // Se quitan todos y vuelven de a uno, en el orden en que llegaron.
  filas = filas.filter((p) => !porMover.includes(p));
  for (const p of porMover) {
    const nuevo = ubicar(
      { ...p, moneda: 'CLP', entra: true },
      filas,
      turnos,
      reserva,
      desde,
    );
    // Lo que cubría un pago a mano no entra solo a una caja cerrada.
    const turno = turnos.find((t) => t.id === nuevo.turno_de_caja_id);
    const lugar: Lugar =
      p.entrada === 'ya_registrado' &&
      nuevo.entrada === 'en_caja' &&
      turno?.cerrada_en
        ? { ...nuevo, entrada: 'por_revisar', motivo: 'manual_quitado' }
        : nuevo;
    const queda = { ...p, ...lugar, medio: p.medio };
    filas.push(queda);
    if (
      queda.entrada !== p.entrada ||
      queda.motivo !== p.motivo ||
      (queda.entrada !== 'ya_registrado' &&
        queda.turno_de_caja_id !== p.turno_de_caja_id)
    )
      cambios.push({
        id: p.id,
        cambio: {
          entrada: queda.entrada,
          motivo: queda.motivo,
          turno_de_caja_id: queda.turno_de_caja_id,
        },
      });
  }
  return cambios;
};

/** Lo pagado antes del día de llegada ya está en `pagado_antes`: ese pago se
 *  muestra, pero no se resta otra vez de lo que falta. */
export const yaEnLoDeAntes = (
  r: { llegada: string | null },
  p: { origen?: string | null; registrado_en: string },
) => p.origen === 'aloha' && !!r.llegada && dia(p.registrado_en) < r.llegada;

/**
 * Al leer la reserva, las transferencias se dan por pagadas antes de llegar.
 * La que ya suma por la caja no: se restaría dos veces de lo que falta. Sin
 * fila todavía (el aviso viene en camino), decide su día.
 */
export const transferenciaEnLaCaja = (
  r: { llegada: string | null },
  pago: Pick<PagoDelConector, 'metodo' | 'dia'>,
  fila: Pick<PagoGuardado, 'entrada' | 'origen' | 'registrado_en'> | undefined,
  desde: string,
): boolean => {
  if (medioDelMetodo(pago.metodo) !== 'transferencia') return false;
  if (fila)
    return (
      fila.entrada !== null &&
      fila.entrada !== 'fuera' &&
      !yaEnLoDeAntes(r, fila)
    );
  return (
    !!r.llegada && !!pago.dia && pago.dia >= r.llegada && pago.dia > dia(desde)
  );
};
