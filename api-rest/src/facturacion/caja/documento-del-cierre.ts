import {
  esDeAloha,
  nombreDelItem,
  type DocumentoDelTurno,
  type TurnoParaCuadrar,
} from './cuadre';
import { correccionesDeLaVenta, partesDeLaVenta } from './venta-dividida';

/**
 * UN DOCUMENTO DEL TURNO, PARA LA LISTA ÚNICA DEL CIERRE (doc 19 §9.90).
 * Puro. La boleta es un dato de la venta: qué se vendió, con qué se pagó
 * (entera o dividida) y, si es de una cabaña, de qué pago es.
 */
export const documentoDelCierre = (
  d: DocumentoDelTurno,
  divididas: TurnoParaCuadrar['ventas_divididas'],
  pagos: { id: number; reserva_id?: string }[],
) => ({
  id: d.id,
  tipo: d.tipo,
  folio: d.folio,
  estado: d.estado,
  total: d.total,
  medio_de_pago: d.medio_de_pago,
  emitido_en: d.emitido_en,
  // §9.45: la solicitud de recepción que esta fila representa.
  solicitud_id: d.solicitud_id ?? null,
  // Doc 26 §6: boleta de cabaña; su plata va por el pago.
  de_aloha: esDeAloha(d),
  /** El pago de este cierre que boletea; nulo si no es de una cabaña o su
   *  plata no entró en este turno. */
  pago_id: d.aloha_reserva_id
    ? (pagos.find((p) => p.reserva_id === d.aloha_reserva_id)?.id ?? null)
    : null,
  /** «2 × Ticket diario, Tinaja». */
  descripcion: (d.detalle ?? [])
    .map((l) => {
      const nombre = nombreDelItem(l.descripcion ?? '');
      return nombre && (l.cantidad ?? 1) > 1
        ? `${l.cantidad} × ${nombre}`
        : nombre;
    })
    .filter(Boolean)
    .join(', '),
  partes: partesDeLaVenta(divididas, d),
  cambios: correccionesDeLaVenta(divididas, d).map(({ antes, por, en }) => ({
    antes,
    por,
    en,
  })),
});
