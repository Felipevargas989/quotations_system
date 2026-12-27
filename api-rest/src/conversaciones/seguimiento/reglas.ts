import { sumarDias } from 'src/quotations/generar/fechas';
import { seguimientosDe } from 'src/quotations/seguimiento/cuantos-van';
import {
  compromisoVivo,
  ddmm,
  ESTADOS_CON_SEGUIMIENTO,
  fechaEnChile,
  type NotaDeBitacora,
} from 'src/quotations/seguimiento/elegibles';
import { SEGUIMIENTOS_ANTES_DE_LLAMAR } from 'src/quotations/seguimiento/envio';
import { correosDeLaCotizacion } from 'src/quotations/seguimiento/ultimo-correo';
import {
  llenar,
  numeroDeWhatsapp,
  PLANTILLAS_DE_CHAT,
  type Plantilla,
} from '../nuevo-chat/plantillas';
import type { CotizacionParaEscribir } from './seguimiento.repository';

// LOS SEGUIMIENTOS (doc 28 §90 y §91; Felipe, 27-12-2026): el correo primero,
// WhatsApp si no hay correo, y a quien no responde se le llama o se da de baja.
// Aquí se decide; mandan `seguimiento-por-whatsapp` y `revisar-seguimientos`.

/** Con esto se reconoce en la bitácora: no se le escribe dos veces. */
const ENVIADO = 'Seguimiento por WhatsApp enviado';
const NO_LLEGO = 'El seguimiento por WhatsApp no llegó';

export const notaDeEnviado = (canal: string) =>
  `${ENVIADO} desde ${canal}. Si no contesta, toca llamarlo o darlo de baja.`;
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

/** Lo que lee el equipo en el chat que se abre al escribirle. */
export const notaParaElChat = (q: CotizacionParaEscribir) =>
  `Le escribimos por su cotización N° ${String(q.quotation_number)}: ${[
    q.event_type,
    q.event_date?.slice(0, 10),
    q.people_count && `${String(q.people_count)} personas`,
  ]
    .filter(Boolean)
    .join(
      ', ',
    )}. Si quiere confirmarla o cambiarla, lo ve una persona del equipo.`;

/** Entre un seguimiento y el siguiente. */
export const DIAS_DE_ESPERA = 7;

export interface LoQueSeSabe {
  notas: NotaDeBitacora[];
  hoy: string;
  conTope: boolean;
  /** El buzón donde espera un borrador de antes. */
  borradorEn: string | null;
  /** Su último mensaje en Comunicaciones, y en qué chat. */
  escribio: { en: string; chat: number } | null;
  /** Hay un número desde donde escribir primero. */
  hayWhatsapp: boolean;
}

export interface Reparto {
  grupo: 'enviar' | 'llamar' | 'todavia_no';
  via: 'correo' | 'whatsapp' | null;
  /** Por qué no se envía. */
  motivo: string | null;
  van: number;
  ultimo: string | null;
  chat: number | null;
}

/** En qué grupo de la ventana va, o null si hoy no le toca nada. */
export const repartir = (
  q: CotizacionParaEscribir,
  s: LoQueSeSabe,
): Reparto | null => {
  if (!ESTADOS_CON_SEGUIMIENTO.includes(q.quotation_status)) return null;
  if (yaPaso(q, s.hoy)) return null;
  const compromiso = compromisoVivo(s.notas);
  const proximo = compromiso?.next_contact_date?.slice(0, 10);
  if (!proximo || proximo >= s.hoy) return null;

  const { van, ultimo, pidioCambio } = seguimientosDe(
    s.notas,
    s.escribio?.en ?? null,
  );
  const es = (
    grupo: Reparto['grupo'],
    motivo: string | null,
    mas: Partial<Reparto> = {},
  ): Reparto => ({ grupo, motivo, via: null, van, ultimo, chat: null, ...mas });

  if (s.conTope)
    return es(
      'todavia_no',
      'Tiene tope de calendario: decide primero si sigue con su fecha',
    );
  if (s.borradorEn)
    return es(
      'todavia_no',
      `Hay un borrador esperando en ${s.borradorEn.split('@')[0]}@: envíalo o bórralo`,
    );
  if (
    s.escribio &&
    sumarDias(fechaEnChile(new Date(s.escribio.en)), DIAS_DE_ESPERA) > s.hoy
  )
    return es('todavia_no', 'Escribió esta semana: síguelo en su chat', {
      chat: s.escribio.chat,
    });
  if (van >= SEGUIMIENTOS_ANTES_DE_LLAMAR)
    return es('llamar', `Lleva ${String(van)} seguimientos y no responde`);
  if (compromiso?.tipo === 'llamada')
    return es('llamar', `Tocaba llamar el ${ddmm(proximo)}`);
  if (compromiso?.tipo === 'reunion')
    return es('llamar', `Tocaba una reunión el ${ddmm(proximo)}`);
  if (pidioCambio)
    return es('todavia_no', 'Pidió un cambio: corrige la cotización');

  const correo = correosDeLaCotizacion(q).length > 0;
  const celular = esCelular(aQuienEscribirle(q).telefono);
  if (!correo && !celular)
    return es('todavia_no', 'Falta un correo o un celular');
  if (!correo && yaSeLeEnvio(s.notas))
    return es('llamar', 'No respondió el WhatsApp y no tiene correo');
  const desde = ultimo && sumarDias(ultimo, DIAS_DE_ESPERA);
  if (ultimo && desde && desde > s.hoy) {
    const evento = q.event_date?.slice(0, 10);
    // Esperar la semana sería escribirle cuando ya pasó.
    return evento && evento <= desde
      ? es(
          'llamar',
          `Se le escribió el ${ddmm(ultimo)} y su evento es ${evento === s.hoy ? 'hoy' : `el ${ddmm(evento)}`}`,
        )
      : es(
          'todavia_no',
          `Se le escribió el ${ddmm(ultimo)}: desde el ${ddmm(desde)}`,
        );
  }
  if (correo) return es('enviar', null, { via: 'correo' });
  return s.hayWhatsapp
    ? es('enviar', null, { via: 'whatsapp' })
    : es('todavia_no', 'No hay un WhatsApp desde donde escribirle');
};
