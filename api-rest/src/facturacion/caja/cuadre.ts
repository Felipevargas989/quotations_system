import {
  MEDIOS_DE_PAGO,
  type MedioDePago,
} from '../facturas/pago-de-la-factura';
import { validacionDe, type ParteDelPago, type Validacion } from './validacion';
import { partesDeLaVenta, type VentaDividida } from './venta-dividida';

/**
 * EL CUADRE DE LA CAJA DE RECEPCIÓN (doc 19 §9.43, sprint 2). Puro: recibe
 * el turno, sus documentos y sus movimientos de efectivo (ingresos y
 * retiros, §9.51), y no lee la base.
 *
 * - Lo esperado sale de los documentos emitidos del turno: el efectivo es el
 *   sencillo más lo vendido en efectivo más los ingresos menos los retiros
 *   (§9.51); débito, crédito y transferencia, lo vendido con cada uno.
 * - §9.51: un ingreso (plata que mandan el dueño o la administradora) no es
 *   venta: no entra a lo vendido ni a lo vendido por ítem; solo al efectivo.
 * - §9.86: un ingreso anotado después del cierre puede ser con débito,
 *   crédito o transferencia (el pago de un evento): suma a lo esperado de
 *   ese medio, no al efectivo.
 * - Lo declarado lo anotó quien cerró, sin ver lo esperado (cierre ciego).
 * - La diferencia es declarado menos esperado: positiva sobra, negativa
 *   falta. §9.89: si quien revisa validó otro monto, manda el validado; lo
 *   declarado queda a la vista.
 * - Lo vendido: cada ítem del tarifario con su cantidad y su monto con IVA.
 * - §9.45: la venta es del turno en que se cobró. Las solicitudes de
 *   recepción cuentan como lo emitido: la pendiente, la rechazada (la plata
 *   entró; solo no va al SII) y la aprobada cuyo documento no salió. La
 *   aprobada con su documento emitido cuenta UNA vez: por el documento
 *   (`conLasSolicitudes`).
 * - Doc 26 §6 (05-12-2026): la plata de una cabaña la cuenta el pago que se
 *   registró en Aloha con la caja abierta (`PagoParaCuadrar`), no la boleta:
 *   la boleta de una reserva de Aloha (`aloha_reserva_id`, también la
 *   emitida desde su solicitud) entra a lo vendido por ítem pero no a la
 *   plata, para no contarla dos veces. Aloha no distingue débito de
 *   crédito: la tarjeta va primero a lo que falta explicar del crédito
 *   declarado y el resto al débito (`repartirTarjetas`); el total calza
 *   siempre.
 */

export interface DocumentoDelTurno {
  id: number;
  tipo: number;
  folio: number | null;
  estado: string;
  total: number;
  medio_de_pago: string | null;
  emitido_en: string | null;
  /** §9.45: la solicitud de recepción que esta fila representa (su id);
   *  nulo en un documento. */
  solicitud_id?: number | null;
  /** §9.90: la solicitud desde la que se emitió este documento. */
  de_solicitud?: number | null;
  /** Doc 26 §6: la reserva de Aloha de esta boleta; su plata la cuenta el
   *  pago de Aloha, no ella. */
  aloha_reserva_id?: string | null;
  detalle: {
    descripcion?: string;
    cantidad?: number;
    precio?: number;
    descuento?: number | null;
    tarifario_id?: number | null;
  }[];
}

export interface TurnoParaCuadrar {
  sencillo_inicial: number;
  declarado_efectivo: number | null;
  declarado_debito: number | null;
  declarado_credito: number | null;
  declarado_transferencia: number | null;
  /** §9.89: lo que validó quien revisa. */
  validaciones?: Validacion[] | null;
  /** §9.90: las ventas pagadas con dos medios. */
  ventas_divididas?: VentaDividida[] | null;
}

export interface LineaDelCuadre {
  medio: MedioDePago;
  vendido: number;
  esperado: number;
  declarado: number | null;
  /** §9.89: lo declarado o, si se corrigió, lo validado. */
  validado: number | null;
  /** §9.89: la corrección que manda, si hay. */
  validacion: Validacion | null;
  diferencia: number | null;
  documentos: number;
  /** §9.86: los ingresos anotados con este medio (no son venta). */
  ingresos: number;
  /** Doc 26 §7: cuánto de lo vendido son pagos de cabañas. */
  cabanas: number;
}

export interface ItemVendido {
  tarifario_id: number | null;
  nombre: string;
  cantidad: number;
  monto: number;
}

const IVA = 0.19;

/** §9.51: un movimiento de efectivo del turno. Sin `tipo` (filas de antes
 *  de la 208), es un retiro. */
export interface MovimientoParaCuadrar {
  monto: number;
  tipo?: string | null;
  /** §9.86: con qué entró un ingreso; sin medio, efectivo. */
  medio?: string | null;
}

export const esIngreso = (m: Pick<MovimientoParaCuadrar, 'tipo'>) =>
  m.tipo === 'ingreso';

/** §9.56: un gasto (plata que sale para pagar algo) resta como un retiro,
 *  pero se cuenta aparte. */
export const esGasto = (m: Pick<MovimientoParaCuadrar, 'tipo'>) =>
  m.tipo === 'gasto';

/** Una solicitud de recepción del turno, como la lee la caja (§9.45). */
export interface SolicitudDelTurno {
  id: number;
  tipo: number;
  estado: string;
  total: number;
  medio_de_pago: string;
  created_at: string;
  detalle: DocumentoDelTurno['detalle'];
  documento_id: number | null;
  /** El estado del documento que la emitió, si hay. */
  documento_estado: string | null;
  /** Doc 26 §6: la reserva de Aloha que boletea, si es de una cabaña. */
  aloha_reserva_id?: string | null;
}

/** Doc 26 §6 y §7: un pago de cabaña registrado con la caja abierta (sin
 *  los quitados). En Eventia se elige uno de los cuatro medios; «tarjeta»
 *  es el de Aloha, que no distingue débito de crédito. */
export interface PagoParaCuadrar {
  monto: number;
  medio: MedioDePago | 'tarjeta';
  /** §9.89: dividido en varios medios. */
  partes?: ParteDelPago[] | null;
}

/** La boleta de una cabaña de Aloha: su plata va por el pago de Aloha. */
export const esDeAloha = (d: Pick<DocumentoDelTurno, 'aloha_reserva_id'>) =>
  !!d.aloha_reserva_id;

/**
 * Doc 26 §6: las tarjetas de Aloha entre débito y crédito. Aloha solo dice
 * «tarjeta»: va primero a lo declarado en crédito que Eventia no explica y
 * el resto al débito. Con la caja abierta (sin declarar), todo al débito.
 */
export const repartirTarjetas = (
  tarjetas: number,
  creditoDeEventia: number,
  declaradoCredito: number | null,
) => {
  const alCredito =
    declaradoCredito == null
      ? 0
      : Math.min(tarjetas, Math.max(0, declaradoCredito - creditoDeEventia));
  return { debito: tarjetas - alCredito, credito: alCredito };
};

/** Lo que cuenta en la caja: lo emitido y las solicitudes (§9.45). */
export const cuentaEnLaCaja = (d: Pick<DocumentoDelTurno, 'estado'>) =>
  d.estado === 'emitido' || d.estado.startsWith('solicitud_');

/** La solicitud que cuenta por sí misma: todas, menos la aprobada cuyo
 *  documento salió (ese cuenta por el documento). */
export const cuentaLaSolicitud = (s: SolicitudDelTurno) =>
  !(s.estado === 'aprobada' && s.documento_estado === 'emitido');

/**
 * Los documentos del turno con sus solicitudes (§9.45): cada solicitud que
 * cuenta entra como una fila «solicitud_pendiente», «solicitud_rechazada» o
 * «solicitud_aprobada» (su documento no salió: queda por confirmar o lo
 * rechazó facturacion.cl), y ese documento sale de la lista para que la
 * plata no se cuente dos veces ni se avise como «por confirmar».
 */
export const conLasSolicitudes = <D extends DocumentoDelTurno>(
  documentos: D[],
  solicitudes: SolicitudDelTurno[],
): (D | DocumentoDelTurno)[] => {
  const cuentan = solicitudes.filter(cuentaLaSolicitud);
  const tapados = new Set(
    cuentan.map((s) => s.documento_id).filter((id): id is number => !!id),
  );
  // Doc 26 §6: la boleta emitida desde la solicitud de una cabaña no lleva
  // la marca de la reserva (la lleva su solicitud): se la pone acá.
  const deAloha = new Map(
    solicitudes
      .filter((s) => s.aloha_reserva_id && s.documento_id)
      .map((s) => [s.documento_id as number, s.aloha_reserva_id as string]),
  );
  // §9.90: de qué solicitud salió, para que su división la siga.
  const deSolicitud = new Map(
    solicitudes
      .filter((s) => s.documento_id)
      .map((s) => [s.documento_id as number, s.id]),
  );
  return [
    ...documentos
      .filter((d) => !tapados.has(d.id))
      .map((d) => ({
        ...d,
        ...(deAloha.has(d.id) && !d.aloha_reserva_id
          ? { aloha_reserva_id: deAloha.get(d.id) }
          : {}),
        ...(deSolicitud.has(d.id)
          ? { de_solicitud: deSolicitud.get(d.id) }
          : {}),
      })),
    ...cuentan.map(
      (s): DocumentoDelTurno => ({
        id: s.id,
        solicitud_id: s.id,
        tipo: s.tipo,
        folio: null,
        estado:
          s.estado === 'rechazada'
            ? 'solicitud_rechazada'
            : s.estado === 'aprobada'
              ? 'solicitud_aprobada'
              : 'solicitud_pendiente',
        total: Number(s.total),
        medio_de_pago: s.medio_de_pago,
        emitido_en: s.created_at,
        detalle: s.detalle ?? [],
        aloha_reserva_id: s.aloha_reserva_id ?? null,
      }),
    ),
  ];
};

/** El monto con IVA de una línea: la boleta lo trae con IVA; la factura,
 *  en neto (con su descuento). */
export const conIvaDe = (
  tipo: number,
  l: DocumentoDelTurno['detalle'][number],
) => {
  const base =
    (l.cantidad ?? 0) * (l.precio ?? 0) * (1 - (l.descuento ?? 0) / 100);
  return Math.round(tipo === 39 ? base : base * (1 + IVA));
};

/** El nombre del ítem sin la cabaña del comienzo («Cabaña 4 · …»). */
export const nombreDelItem = (descripcion: string) =>
  descripcion.includes(' · ')
    ? descripcion.slice(descripcion.indexOf(' · ') + 3)
    : descripcion;

/**
 * Lo vendido por ítem, con su cantidad y su monto con IVA: los del tarifario
 * por su ítem y las líneas a mano por lo que dicen. Lo usan el cuadre de la
 * caja y «Lo vendido».
 */
export const vendidoPorItem = (
  documentos: Pick<DocumentoDelTurno, 'tipo' | 'detalle'>[],
): ItemVendido[] => {
  const items = new Map<string, ItemVendido>();
  for (const d of documentos)
    for (const l of d.detalle ?? []) {
      const nombre = nombreDelItem(l.descripcion ?? '');
      const clave =
        l.tarifario_id != null ? `t${l.tarifario_id}` : `n${nombre}`;
      const item = items.get(clave) ?? {
        tarifario_id: l.tarifario_id ?? null,
        nombre,
        cantidad: 0,
        monto: 0,
      };
      item.cantidad += Number(l.cantidad ?? 0);
      item.monto += conIvaDe(d.tipo, l);
      items.set(clave, item);
    }
  return [...items.values()].sort(
    (a, b) => b.monto - a.monto || a.nombre.localeCompare(b.nombre, 'es'),
  );
};

/** §9.86: el medio de un ingreso (los de antes, efectivo). */
const medioDe = (m: MovimientoParaCuadrar) => m.medio ?? 'efectivo';

export const cuadrar = (
  turno: TurnoParaCuadrar,
  documentos: DocumentoDelTurno[],
  movimientos: MovimientoParaCuadrar[],
  pagosDeAloha: PagoParaCuadrar[] = [],
) => {
  // §9.45: lo emitido y las solicitudes del turno (`conLasSolicitudes`).
  const emitidos = documentos.filter(cuentaEnLaCaja);
  // Doc 26 §6: la plata de las cabañas va por sus pagos de Aloha.
  const conPlata = emitidos.filter((d) => !esDeAloha(d));
  // §9.90: una venta con dos medios cuenta por cada una de sus partes.
  const ventas = conPlata.flatMap(
    (d): { medio: string | null; monto: number }[] =>
      partesDeLaVenta(turno.ventas_divididas, d) ?? [
        { medio: d.medio_de_pago, monto: Number(d.total) },
      ],
  );
  const vendidoCon = (medio: string) =>
    ventas.filter((v) => v.medio === medio).reduce((s, v) => s + v.monto, 0);
  // §9.89: un pago dividido cuenta por cada una de sus partes.
  const partes = pagosDeAloha.flatMap(
    (p): Pick<PagoParaCuadrar, 'medio' | 'monto'>[] => p.partes ?? [p],
  );
  const pagosCon = (medio: PagoParaCuadrar['medio']) =>
    partes
      .filter((p) => p.medio === medio)
      .reduce((s, p) => s + Number(p.monto), 0);
  const ingresosCon = (medio: string) =>
    movimientos
      .filter((m) => esIngreso(m) && medioDe(m) === medio)
      .reduce((s, m) => s + Number(m.monto), 0);
  const tarjetas = repartirTarjetas(
    pagosCon('tarjeta'),
    vendidoCon('credito') + ingresosCon('credito') + pagosCon('credito'),
    validacionDe(turno.validaciones, 'credito')?.monto ??
      (turno.declarado_credito == null
        ? null
        : Number(turno.declarado_credito)),
  );
  const deAloha: Record<MedioDePago, number> = {
    efectivo: pagosCon('efectivo'),
    debito: pagosCon('debito') + tarjetas.debito,
    credito: pagosCon('credito') + tarjetas.credito,
    transferencia: pagosCon('transferencia'),
  };
  const suma = (lista: MovimientoParaCuadrar[]) =>
    lista.reduce((s, m) => s + Number(m.monto), 0);
  const totalIngresos = suma(movimientos.filter(esIngreso));
  const totalGastos = suma(movimientos.filter(esGasto));
  const totalRetiros = suma(
    movimientos.filter((m) => !esIngreso(m) && !esGasto(m)),
  );
  const declarado: Record<MedioDePago, number | null> = {
    efectivo: turno.declarado_efectivo,
    debito: turno.declarado_debito,
    credito: turno.declarado_credito,
    transferencia: turno.declarado_transferencia,
  };
  const lineas: LineaDelCuadre[] = MEDIOS_DE_PAGO.map((medio) => {
    const vendido = vendidoCon(medio) + deAloha[medio];
    const esperado =
      medio === 'efectivo'
        ? Number(turno.sencillo_inicial) +
          vendido +
          ingresosCon(medio) -
          totalRetiros -
          totalGastos
        : vendido + ingresosCon(medio);
    const dec = declarado[medio] == null ? null : Number(declarado[medio]);
    const validacion =
      dec == null ? null : validacionDe(turno.validaciones, medio);
    const validado = validacion?.monto ?? dec;
    return {
      medio,
      vendido,
      esperado,
      declarado: dec,
      validado,
      validacion,
      diferencia: validado == null ? null : validado - esperado,
      documentos: ventas.filter((v) => v.medio === medio).length,
      ingresos: ingresosCon(medio),
      cabanas: deAloha[medio],
    };
  });
  const cerrado = lineas.every((l) => l.declarado != null);
  const esperado = lineas.reduce((s, l) => s + l.esperado, 0);
  const declaradoTotal = cerrado
    ? lineas.reduce((s, l) => s + (l.declarado ?? 0), 0)
    : null;
  const validadoTotal = cerrado
    ? lineas.reduce((s, l) => s + (l.validado ?? 0), 0)
    : null;

  return {
    lineas,
    vendido:
      conPlata.reduce((s, d) => s + Number(d.total), 0) +
      pagosDeAloha.reduce((s, p) => s + Number(p.monto), 0),
    // Doc 26 §6: lo que entró por los pagos de cabañas de Aloha.
    aloha: {
      efectivo: deAloha.efectivo,
      tarjetas: deAloha.debito + deAloha.credito,
      pagos: pagosDeAloha.length,
    },
    ingresos: totalIngresos,
    retiros: totalRetiros,
    gastos: totalGastos,
    esperado,
    declarado: declaradoTotal,
    validado: validadoTotal,
    diferencia: validadoTotal == null ? null : validadoTotal - esperado,
    porConfirmar: documentos.filter((d) => d.estado === 'por_confirmar').length,
    vendidoPorItem: vendidoPorItem(emitidos),
  };
};
