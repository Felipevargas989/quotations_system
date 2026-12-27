import { sumarDias } from 'src/quotations/generar/fechas';
import {
  ddmm,
  fechaEnChile,
  type NotaDeBitacora,
} from 'src/quotations/seguimiento/elegibles';
import { proximaFecha } from 'src/quotations/seguimiento/proximo';
import type { TipoDeCanal } from '../meta/entrada';
import type { Mensaje } from '../tipos';
import { NO_SIGUE } from './reglas';
import type {
  ChatQueContesto,
  CotizacionParaEscribir,
} from './seguimiento.repository';

// LO QUE CONTESTÓ EL CLIENTE MUEVE SU PRÓXIMO SEGUIMIENTO (doc 28 §92; Felipe,
// 27-12-2026: «tiene que ir de la mano con las respuestas»). La IA solo dice
// qué contestó; la fecha y el texto salen de aquí.

const HORA = 3_600_000;
/** Que termine la conversación antes de leerla. */
const CALLADO_MS = 3 * HORA;
/** Si espera a una persona, se le da el día. */
const SIN_ATENDER_MS = 24 * HORA;

export const CLASES = [
  'lo_esta_viendo',
  'pide_un_cambio',
  'la_quiere',
  'no_sigue',
  'otra_cosa',
] as const;

export interface LoQueDijo {
  /** El número de la cotización, o 0. */
  cotizacion: number;
  clase: (typeof CLASES)[number];
  /** AAAA-MM-DD si dijo cuándo avisa; si no, vacío. */
  avisa: string;
  resumen: string;
}

export const yaSePuedeLeer = (
  c: Pick<
    ChatQueContesto,
    'ultimo_sentido' | 'ultimo_mensaje_en' | 'espera_equipo_en'
  >,
  ahora = Date.now(),
): boolean =>
  ahora - Date.parse(c.ultimo_mensaje_en) >=
  (c.ultimo_sentido === 'sale' && !c.espera_equipo_en
    ? CALLADO_MS
    : SIN_ATENDER_MS);

const TOPE_DE_MENSAJES = 16;
const TOPE_DEL_TEXTO = 800;

/** Lo que lee la IA: la conversación con una línea donde se envió cada
 *  cotización. Lo que pidió antes ya venía en ella (la 902, §94). */
export const conversacionMarcada = (
  mensajes: Pick<Mensaje, 'sentido' | 'estado' | 'texto' | 'enviado_en'>[],
  cotizaciones: Pick<CotizacionParaEscribir, 'quotation_number' | 'sent_at'>[],
): string[] =>
  [
    ...mensajes
      .filter((m) => m.texto?.trim() && m.estado !== 'fallo')
      .slice(-TOPE_DE_MENSAJES)
      .map((m) => ({
        en: Date.parse(m.enviado_en),
        linea: `[${fechaEnChile(new Date(m.enviado_en))}] ${m.sentido === 'entra' ? 'CLIENTE' : 'NOSOTROS'}: ${m.texto!.slice(0, TOPE_DEL_TEXTO)}`,
      })),
    ...cotizaciones.flatMap((q) =>
      q.sent_at
        ? [
            {
              en: Date.parse(q.sent_at),
              linea: `=== AQUÍ SE LE ENVIÓ LA COTIZACIÓN N° ${String(q.quotation_number)} ===`,
            },
          ]
        : [],
    ),
  ]
    .sort((a, b) => a.en - b.en)
    .map((x) => x.linea);

const DE_LA_CASA = /^(bela|belia|asistente)$/i;

/** ¿Su próximo contacto es de antes de que escribiera, y no lo fijó una
 *  persona para más adelante? */
export const hayQueMoverlo = (
  notas: NotaDeBitacora[],
  escribio: string,
  hoy: string,
): boolean => {
  const ultima = [...notas]
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .find((n) => n.next_contact_date);
  if (!ultima?.next_contact_date) return true;
  if (Date.parse(ultima.created_at) > Date.parse(escribio)) return false;
  const suya =
    DE_LA_CASA.test(ultima.author_name?.trim() ?? '') ||
    /^cotizaci[oó]n enviada por /i.test(ultima.note ?? '');
  return (
    suya ||
    !!ultima.next_contact_done_at ||
    ultima.next_contact_date.slice(0, 10) < hoy
  );
};

const POR: Record<TipoDeCanal, string> = {
  whatsapp: 'WhatsApp',
  messenger: 'Messenger',
  instagram: 'Instagram',
  correo: 'correo',
  prueba: 'un ensayo',
};

/** La línea de la bitácora, o null si no hablaba de la cotización. */
export const notaDeLoQueDijo = (
  q: Pick<CotizacionParaEscribir, 'event_date'>,
  por: TipoDeCanal,
  d: LoQueDijo,
  hoy: string,
): {
  note: string;
  tipo: 'correo' | 'whatsapp' | 'llamada' | 'otro';
  next_contact_date: string | null;
} | null => {
  if (d.clase === 'otra_cosa') return null;
  const hablado = d.resumen.trim() ? ` Lo hablado: ${d.resumen.trim()}` : '';
  if (d.clase === 'no_sigue')
    return {
      note: `${NO_SIGUE}, por ${POR[por]}. Toca darla de baja.${hablado}`,
      tipo: 'llamada',
      // Desde ayer: aparece hoy mismo en la lista.
      next_contact_date: sumarDias(hoy, -1),
    };
  const tope = proximaFecha(q.event_date, hoy, 120) && maximo(q, hoy);
  const dicha =
    /^\d{4}-\d{2}-\d{2}$/.test(d.avisa) && d.avisa > hoy && tope
      ? d.avisa < tope
        ? d.avisa
        : tope
      : null;
  const fecha =
    d.clase === 'la_quiere'
      ? proximaFecha(q.event_date, hoy, 1)
      : d.clase === 'pide_un_cambio'
        ? proximaFecha(q.event_date, hoy, 3)
        : (dicha ?? proximaFecha(q.event_date, hoy));
  const que = {
    lo_esta_viendo: 'Cliente respondió',
    pide_un_cambio: 'Cliente pidió un cambio',
    la_quiere: 'Cliente respondió que la quiere',
  }[d.clase];
  return {
    note: `${que}, por ${POR[por]}.${fecha ? ` Próximo contacto el ${ddmm(fecha)}${dicha && d.clase === 'lo_esta_viendo' ? ', cuando dijo que avisaba' : ''}.` : ''}${hablado}`,
    tipo:
      d.clase === 'la_quiere'
        ? 'llamada'
        : por === 'correo' || por === 'whatsapp'
          ? por
          : 'otro',
    next_contact_date: fecha,
  };
};

/** Lo más lejos que se deja: tres meses, y dos días antes del evento. */
function maximo(q: Pick<CotizacionParaEscribir, 'event_date'>, hoy: string) {
  const lejos = sumarDias(hoy, 90);
  const dia = q.event_date?.slice(0, 10);
  const antes = dia ? sumarDias(dia, -2) : lejos;
  return antes < lejos ? antes : lejos;
}
