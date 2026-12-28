import { MEDIOS_DE_PAGO, type MedioDePago } from "../../constants/facturacion";
import {
  boletearReserva,
  type ReservaPorBoletear,
} from "../../services/aloha.service";
import type { CobroDeCabana } from "../../services/cobros.service";
import {
  aprobarSolicitud,
  type Solicitud,
} from "../../services/solicitudes.service";
import { RECEPTOR_VACIO } from "../postventa/facturacion/datosDeLaFactura";
import { nombreDeLaCabana } from "./rotuloDeCabana";
import { nombreDelTipo } from "./solicitudes";
import type { DatosDeLaFila, FilaParaEmitir, ResultadoDeLaFila } from "./tanda";

// CADA CABAÑA, UNA SOLA VEZ (doc 26 §7.4; Felipe, 17-12-2026: *"creo que no
// conversa mi pestaña de cabañas con la de recepción"*). La reserva y lo que
// recepción pidió de ella son la misma fila. Quien aprueba la emite ahí: con
// solicitud, se aprueba; sin ella, se emite directo. La solicitud que no es
// de una reserva de Aloha (vendida suelta) va en su propia fila.

export interface PendienteDeCabana {
  id: string;
  /** Nula en la solicitud que no es de una reserva de la lista. */
  r: ReservaPorBoletear | null;
  /** La de recepción sin resolver, si quien mira puede aprobarla. */
  s: Solicitud | null;
}

const viva = (s: Solicitud) =>
  s.estado === "pendiente" || s.estado === "emitiendo";

/** Las solicitudes de cabañas sin resolver. */
export const vivasDeCabanas = (solicitudes: readonly Solicitud[]) =>
  solicitudes.filter((s) => s.origen === "cabanas" && viva(s));

/** Ya pedida: con su solicitud a la vista o, para recepción, en camino. */
export const pedida = (p: PendienteDeCabana) => !!p.s || !!p.r?.en_camino;

/** Las reservas con su solicitud; las pedidas primero, que esperan a otro. */
export const juntar = (
  reservas: readonly ReservaPorBoletear[],
  solicitudes: readonly Solicitud[],
): PendienteDeCabana[] => {
  const vivas = vivasDeCabanas(solicitudes);
  const ids = new Set(reservas.map((r) => r.reserva_id));
  const filas: PendienteDeCabana[] = [
    ...reservas.map((r) => ({
      id: r.reserva_id,
      r,
      s: vivas.find((s) => s.aloha_reserva_id === r.reserva_id) ?? null,
    })),
    ...vivas
      .filter((s) => !s.aloha_reserva_id || !ids.has(s.aloha_reserva_id))
      .map((s) => ({ id: `solicitud-${s.id}`, r: null, s })),
  ];
  return [...filas.filter(pedida), ...filas.filter((p) => !pedida(p))];
};

/** Lo que cuenta la pestaña: lo que alguien tiene que hacer. La ya pedida,
 *  solo para quien la aprueba. */
export const porHacer = (filas: readonly PendienteDeCabana[]) =>
  filas.filter(
    ({ r, s }) =>
      !!s || (!!r && (r.por_boletear > 0 || !!r.pide_monto || r.revisar)),
  );

/** Se puede emitir (o solicitar) ahora. */
export const seEmite = ({ r, s }: PendienteDeCabana) =>
  s
    ? s.estado === "pendiente"
    : !!r &&
      !r.revisar &&
      !r.en_camino &&
      (r.por_boletear > 0 || !!r.pide_monto);

/** Con qué pagó, si fue uno solo. «Tarjeta» no sirve para la boleta: hay
 *  que elegir débito o crédito (§7.5). */
export const medioCobrado = (c: CobroDeCabana): MedioDePago | null => {
  const [medio, ...otros] = new Set(c.pagos.map((p) => p.medio));
  return !medio || otros.length > 0 || medio === "tarjeta" ? null : medio;
};

/** La de «Check-in hoy»: pagada en recepción se emite sin esperar el
 *  check-in (§7.2), así que puede no estar en la otra lista. */
export const delCobro = (
  c: CobroDeCabana,
  solicitudes: readonly Solicitud[],
): PendienteDeCabana => {
  const medio = medioCobrado(c);
  const d = c.documento;
  return {
    id: c.reserva_id,
    s:
      vivasDeCabanas(solicitudes).find(
        (s) => s.aloha_reserva_id === c.reserva_id,
      ) ?? null,
    r: {
      reserva_id: c.reserva_id,
      codigo: c.codigo,
      cabana: c.cabana,
      numero: c.numero,
      huesped: c.huesped,
      correo: c.correo ?? null,
      llegada: c.llegada,
      salida: c.salida,
      noches: null,
      estado: null,
      total: c.total,
      pagado: d?.pagado ?? 0,
      saldo: 0,
      boleteado: d?.boleteado ?? 0,
      por_boletear: d?.por_pedir ?? 0,
      pide_monto: d?.pide_monto ?? false,
      moneda: c.moneda,
      pagado_en_moneda: c.moneda === "CLP" ? null : c.pagado_antes,
      en_camino: d?.en_camino ?? false,
      motivo: null,
      atrasada: false,
      revisar: false,
      canal_nombre: c.canal_nombre,
      medio_cobrado: medio,
    },
  };
};

/** «US$126,36», lo pagado en la moneda de la reserva; nulo en pesos. */
export const enSuMoneda = (r: ReservaPorBoletear) =>
  r.moneda && r.moneda !== "CLP"
    ? `${r.moneda === "USD" ? "US$" : `${r.moneda} `}${(r.pagado_en_moneda ?? 0).toLocaleString("es-CL", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    : null;

/** Lo vendido en una línea, sin la cabaña del comienzo. */
export const loVendido = (s: Solicitud) =>
  s.lineas
    .map((l) => {
      const que =
        s.para && l.descripcion.startsWith(`${s.para} · `)
          ? l.descripcion.slice(s.para.length + 3)
          : l.descripcion;
      return `${l.cantidad} × ${que}`;
    })
    .join(" · ");

export const medioEnPalabras = (m: string) =>
  MEDIOS_DE_PAGO.find((x) => x.value === m)?.label ?? m;

export const nombreDelPendiente = ({ r, s }: PendienteDeCabana) =>
  r ? nombreDeLaCabana(r) : (s?.para ?? nombreDelTipo(s?.tipo ?? 39));

/** La fila de la ventana de emisión. Con solicitud, abre como la pidió
 *  recepción (doc 19 §9.81: se puede cambiar); sin ella, boleta de fábrica
 *  (el 98 % de las cabañas) y el medio que anotó recepción al cobrar. */
export const filaParaEmitir = (
  p: PendienteDeCabana,
  telefono?: string | null,
): FilaParaEmitir => {
  const { r, s } = p;
  if (s)
    return {
      id: p.id,
      titulo: nombreDelPendiente(p),
      detalle: r?.codigo ?? loVendido(s),
      quien:
        s.receptor?.razon_social ||
        s.rut ||
        r?.huesped ||
        s.solicitada_por_nombre,
      monto: s.total,
      inicial: {
        tipo: s.tipo === 33 ? "factura" : "boleta",
        medio: s.medio_de_pago,
        correo: s.correo ?? s.receptor?.correo ?? "",
        receptor: s.receptor
          ? { ...RECEPTOR_VACIO, ...s.receptor }
          : RECEPTOR_VACIO,
      },
    };
  return {
    id: p.id,
    telefono: telefono ?? null,
    titulo: nombreDelPendiente(p),
    detalle: r?.codigo,
    quien: r?.huesped,
    monto: r?.por_boletear ?? 0,
    pideMonto: r?.pide_monto ? enSuMoneda(r) : null,
    inicial: {
      tipo: "boleta",
      medio: r?.medio_cobrado ?? "",
      correo: r?.correo ?? "",
      receptor: RECEPTOR_VACIO,
    },
  };
};

/** Con solicitud la aprueba y emite; sin ella emite la reserva (o la
 *  solicita, si es recepción: lo decide el motor). */
export const emitirPendiente = async (
  p: PendienteDeCabana,
  d: DatosDeLaFila,
): Promise<ResultadoDeLaFila> => {
  if (p.s) {
    const r = await aprobarSolicitud(p.s.id, {
      tipo: d.tipo === "factura" ? 33 : 39,
      ...(d.medio ? { medio_de_pago: d.medio } : {}),
      correo: d.correo.trim() || null,
      ...(d.tipo === "factura" ? { receptor: d.receptor } : {}),
    });
    if (r.documento.estado === "por_confirmar")
      return { como: "por_confirmar" };
    return {
      como: "emitida",
      folio: r.documento.folio,
      aviso: r.aviso ?? null,
    };
  }
  const r = await boletearReserva(p.id, {
    correo: d.correo.trim(),
    medio_de_pago: d.medio as MedioDePago,
    tipo: d.tipo,
    ...(d.tipo === "factura" ? { receptor: d.receptor } : {}),
    ...(d.monto ? { monto: d.monto } : {}),
  });
  if (r.boleta?.estado === "por_confirmar") return { como: "por_confirmar" };
  if (r.solicitud) return { como: "solicitada" };
  return {
    como: "emitida",
    folio: (d.tipo === "factura" ? r.factura?.folio : r.boleta?.folio) ?? null,
    aviso: r.aviso,
  };
};
