import type { CotizacionDelChat } from './cotizaciones-del-chat.repository';

/** Lo que BelIA sabe de la cotización de ese chat (doc 28 §32). */
export interface CotizacionParaBelia {
  datos: Record<string, unknown>;
  montos: number[];
  /** Ya se creó: no prepara otra encima. */
  hecha: boolean;
}

/** Desde cuándo sabe algo nuevo que contar: solo cuando ya le llegó. */
export const cambioDeLaCotizacion = (c: CotizacionDelChat | null): number =>
  (c?.estado === 'enviada' && Date.parse(c.resuelta_en ?? '')) || 0;

/** Ya le llegó: por el chat, o por correo aunque su tarjeta siga a la vista
 *  por si también se la quieren mandar por aquí (doc 28 §93). */
export const yaSalio = (c: CotizacionDelChat): boolean =>
  c.estado === 'enviada' ||
  (c.estado === 'lista' &&
    !!c.cotizacion &&
    c.cotizacion.quotation_status !== 'solicitada');

const SITUACION: Record<string, string> = {
  solicitada: 'Enviada al cliente. Espera su respuesta.',
  enviada: 'Enviada al cliente. Espera su respuesta.',
  en_negociacion: 'Un ejecutivo la está conversando con el cliente.',
  aceptada: 'Aceptada.',
  realizada: 'El evento ya se hizo.',
};

export const cotizacionParaBelia = (
  c: CotizacionDelChat,
): CotizacionParaBelia => {
  const evento = {
    evento: c.tipo_evento,
    fecha: c.fecha,
    personas: c.adultos + c.ninos,
    pedido: c.pedido,
  };
  if (!yaSalio(c) || !c.cotizacion)
    return {
      datos: {
        situacion:
          'Tenemos sus datos y se la estamos preparando. Todavía no hay valor.',
        ...evento,
      },
      montos: [],
      hecha: c.estado !== 'preparada',
    };
  const q = c.cotizacion;
  const total = Number(q.total_amount) || 0;
  return {
    datos: {
      situacion:
        SITUACION[q.quotation_status] ??
        'Ya no está vigente: si pregunta por ella, pasa el chat.',
      numero: q.quotation_number,
      ...evento,
      fecha: q.event_date?.slice(0, 10) ?? c.fecha,
      personas: q.people_count,
      total,
    },
    montos: [total],
    hecha: true,
  };
};
