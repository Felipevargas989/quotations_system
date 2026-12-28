import { textoDeLosConceptos } from '../aloha/conceptos';
import { documentoDeLaReserva } from '../aloha/por-boletear';
import type { PagoDeAlohaDelTurno } from './caja.repository';
import { esDeAloha, type DocumentoDelTurno } from './cuadre';

/**
 * LO QUE ENTRÓ EN EL TURNO, UNO POR UNO (doc 19 §9.87; Felipe, 16-12-2026:
 * *"en alguna parte debería mostrar el detalle de los movimientos que ella
 * ha ido registrando de venta de vinos, de cabañas"*). Puro.
 *
 * Los pagos de cabañas y las ventas, con su medio y cómo va su documento,
 * para que recepción vea si ya registró algo. Cada peso sale una vez, como
 * en el cuadre: la boleta de una cabaña no va, porque ya está su pago. Sin
 * sumas ni lo que debería haber: el cierre sigue ciego.
 */
export type EstadoDelDocumento =
  | 'sin_pedir'
  | 'solicitada'
  | 'emitida'
  | 'rechazada'
  | 'por_confirmar'
  /** Doc 26 §7.5: un abono de una reserva que aún no llega. */
  | 'al_check_in';

export interface EntradaDelTurno {
  id: string;
  clase: 'cabana' | 'venta';
  titulo: string;
  detalle: string | null;
  monto: number;
  medio: string | null;
  creado_en: string;
  documento: EstadoDelDocumento;
  folio: number | null;
  /** Doc 26 §7.5: el pago de Aloha al que falta decirle débito o crédito
   *  (o que ya se le dijo y se puede corregir). */
  tarjeta_de?: number;
}

const DEL_DOCUMENTO: Record<string, EstadoDelDocumento> = {
  solicitud_pendiente: 'solicitada',
  solicitud_rechazada: 'rechazada',
  solicitud_aprobada: 'por_confirmar',
  emitido: 'emitida',
};

/** El documento de un pago de cabaña, desde la cuenta de la reserva. */
export const estadoDeLaCabana = (
  d: Pick<
    ReturnType<typeof documentoDeLaReserva>,
    'por_pedir' | 'pide_monto' | 'en_camino'
  > & { boleteado?: number },
): EstadoDelDocumento =>
  d.en_camino
    ? 'solicitada'
    : d.por_pedir > 0 || d.pide_monto
      ? 'sin_pedir'
      : d.boleteado === 0
        ? 'al_check_in'
        : 'emitida';

export const entradasDelTurno = (
  pagos: PagoDeAlohaDelTurno[],
  documentos: DocumentoDelTurno[],
  deLaCabana: (pago: PagoDeAlohaDelTurno) => EstadoDelDocumento,
): EntradaDelTurno[] =>
  [
    ...pagos.map(
      (p): EntradaDelTurno => ({
        id: `cabana-${p.id}`,
        clase: 'cabana',
        titulo: [p.cabana, p.huesped].filter(Boolean).join(' · ') || 'Cabaña',
        // Doc 26 §7.3: qué se cobró; sin extras, la reserva.
        detalle: textoDeLosConceptos(p.conceptos, p.monto) ?? p.codigo,
        monto: p.monto,
        medio: p.medio,
        creado_en: p.registrado_en,
        documento: deLaCabana(p),
        folio: null,
        ...(p.origen === 'aloha' &&
        !p.partes &&
        ['tarjeta', 'debito', 'credito'].includes(p.medio)
          ? { tarjeta_de: p.id }
          : {}),
      }),
    ),
    ...documentos
      .filter((d) => !esDeAloha(d) && DEL_DOCUMENTO[d.estado])
      .map(
        (d): EntradaDelTurno => ({
          id: `${d.solicitud_id ? 'solicitud' : 'documento'}-${d.id}`,
          clase: 'venta',
          titulo:
            d.detalle
              .map((l) => l.descripcion)
              .filter(Boolean)
              .join(', ') || 'Venta',
          detalle: d.tipo === 39 ? 'Boleta' : 'Factura',
          monto: d.total,
          medio: d.medio_de_pago,
          creado_en: d.emitido_en ?? '',
          documento: DEL_DOCUMENTO[d.estado],
          folio: d.folio,
        }),
      ),
  ].sort((a, b) => a.creado_en.localeCompare(b.creado_en));
