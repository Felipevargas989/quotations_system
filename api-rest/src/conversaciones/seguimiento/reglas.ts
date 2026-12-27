import {
  compromisoVivo,
  ESTADOS_CON_SEGUIMIENTO,
  type NotaDeBitacora,
} from 'src/quotations/seguimiento/elegibles';
import { correosDeLaCotizacion } from 'src/quotations/seguimiento/ultimo-correo';
import {
  llenar,
  numeroDeWhatsapp,
  PLANTILLAS_DE_CHAT,
  type Plantilla,
} from '../nuevo-chat/plantillas';
import type { CotizacionParaEscribir } from './seguimiento.repository';

// EL SEGUIMIENTO POR WHATSAPP (doc 28 §90; Felipe, 27-12-2026): uno solo por
// cotización. Aquí se decide; quien manda es `seguimiento-por-whatsapp.service`.

/** Con esto se reconoce en la bitácora: no se le escribe dos veces. */
const ENVIADO = 'Seguimiento por WhatsApp enviado';
const NO_LLEGO = 'El seguimiento por WhatsApp no llegó';

export const notaDeEnviado = (canal: string) =>
  `${ENVIADO} desde ${canal}. Si no contesta, no se le insiste.`;
export const notaDeNoLlego = (motivo: string) =>
  `${NO_LLEGO}: ${motivo.replace(/[.\s]+$/, '')}. Hay que contactarlo por otro medio.`;

/** Cuándo salió el último, o null si no hay o si no llegó. */
export const yaSeLeEnvio = (
  notas: Pick<NotaDeBitacora, 'note' | 'created_at'>[],
): string | null => {
  const ultima = [...notas]
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .find((n) =>
      /seguimiento por whatsapp (enviado|no llegó)/i.test(n.note ?? ''),
    );
  return ultima && /whatsapp enviado/i.test(ultima.note ?? '')
    ? ultima.created_at
    : null;
};

/** A quién: el contacto de la cotización; si no tiene teléfono, el cliente. */
export const aQuienEscribirle = (q: CotizacionParaEscribir) => {
  const contacto = q.clients?.client_contacts?.find(
    (c) => c.id === q.client_contact_id,
  );
  const completo =
    contacto?.name?.trim() ||
    q.contact_name?.trim() ||
    q.clients?.name?.trim() ||
    '';
  // De una persona, el primer nombre; una empresa sin contacto, completa.
  const persona = !!(contacto?.name?.trim() || q.contact_name?.trim());
  return {
    telefono:
      numeroDeWhatsapp(contacto?.phone ?? '') ??
      numeroDeWhatsapp(q.clients?.phone ?? ''),
    nombre: (persona ? completo.split(/\s+/)[0] : completo).slice(0, 60),
  };
};

/** Un número fijo de Chile no recibe WhatsApp. */
const esCelular = (t: string | null): t is string =>
  !!t && (!t.startsWith('56') || t.startsWith('569'));

const yaPaso = (q: CotizacionParaEscribir, hoy: string) => {
  const fin = (q.event_end_date ?? q.event_date ?? '').slice(0, 10);
  return !!fin && fin < hoy;
};

/** ¿Se le pregunta si sigue interesado, o es otro asunto de su evento? */
export const esSeguimiento = (q: CotizacionParaEscribir, hoy: string) =>
  ESTADOS_CON_SEGUIMIENTO.includes(q.quotation_status) && !yaPaso(q, hoy);

/** La plantilla aprobada por Meta y sus palabras. */
export const mensajeDe = (q: CotizacionParaEscribir, hoy: string) => {
  const sigue = esSeguimiento(q, hoy);
  const plantilla = PLANTILLAS_DE_CHAT.find(
    (p) => p.id === (sigue ? 'retomar_consulta' : 'cotizacion_o_reserva'),
  ) as Plantilla;
  const dia = q.event_date
    ? new Date(q.event_date).toLocaleDateString('es-CL', {
        timeZone: 'UTC',
        day: 'numeric',
        month: 'long',
      })
    : null;
  const tema = sigue
    ? `la cotización N° ${String(q.quotation_number)}${dia ? ` para el ${dia}` : ''}`
    : 'cotización';
  const { nombre } = aQuienEscribirle(q);
  return {
    plantilla: plantilla.id,
    tema,
    texto: llenar(plantilla, nombre, tema),
  };
};

/** null si le toca WhatsApp hoy; si no, por qué. El correo va primero: solo
 *  si el próximo contacto no es por correo, o no hay correo a donde escribir. */
export const porQueNoVaPorWhatsapp = (
  q: CotizacionParaEscribir,
  notas: NotaDeBitacora[],
  hoy: string,
): string | null => {
  if (!ESTADOS_CON_SEGUIMIENTO.includes(q.quotation_status))
    return 'ya no está enviada ni en negociación.';
  if (yaPaso(q, hoy)) return 'el evento ya pasó.';
  const compromiso = compromisoVivo(notas);
  if (!compromiso?.next_contact_date) return 'no tiene próximo contacto.';
  if (compromiso.next_contact_date.slice(0, 10) >= hoy)
    return 'su próximo contacto todavía no vence.';
  if (
    compromiso.tipo !== 'whatsapp' &&
    !(compromiso.tipo === 'correo' && !correosDeLaCotizacion(q).length)
  )
    return `su próximo contacto es por ${compromiso.tipo ?? 'otro medio'}.`;
  if (!esCelular(aQuienEscribirle(q).telefono))
    return 'el cliente no tiene un celular anotado.';
  return null;
};
