import { esNuestra, type CorreoLeido } from './correo-leido';

// QUÉ CORREO ENTRA A CONVERSACIONES (doc 28 §78). Se decide sin IA, por quién
// lo manda y cómo viene. Lo que no entra se queda en el buzón: nada se borra
// ni se contesta. Ante la duda no entra, y queda a la vista en Canales.

export type Clase = 'cliente' | 'aviso' | 'publicidad' | 'duda' | 'rebote';
export type Veredicto = { clase: Clase; motivo: string };

/** Los formularios que traen clientes: el correo llega de una máquina, pero
 *  se le contesta a la persona. */
const TRAEN_CLIENTES =
  /@(devacas\.cl|devacaschile\.com)$|^wordpress@valledelsolquillon\.cl$/;

/** El formulario de nuestra web sale a nombre de la casa. */
export const traeClientes = (de: string): boolean =>
  TRAEN_CLIENTES.test(de.trim().toLowerCase());

const REBOTE = /^(mailer-daemon|postmaster|microsoftexchange\w*)@/;

/** Sus huéspedes se contestan en el chat de cada portal: el correo rebota. */
const PORTALES =
  /[@.](aloha\.co|alojate\.pro|booking\.com|airbnb\.com|agoda\.(com|global)|trip\.com|expedia\w*\.com|despegar\.com|hotelbeds\.com|hbxgroup\.com|pricetravel\.com|emergingtravel\.com|searchandstay\.com|roombeast\.com|siteminder\.com|littlehotelier\.com)$/;

const EMPRESAS_QUE_AVISAN =
  /[@.](transbank\.cl|santander\.cl|bancoestado\.cl|bci\.cl|bancochile\.cl|scotiabank\.cl|itau\.cl|bancofalabella\.(cl|com)|bancoripley\.cl|mercadopago\.com|tenpo\.cl|sii\.cl|facturacion\.cl|previred\.com|google\.com|microsoft\.com|facebookmail\.com|facebook\.com|metamail\.com|meta\.com|instagram\.com|linkedin\.com|tiktok\S*\.com|sap\.com|ondemand\.com|appsheet\.com|eventi-app\.com|intercom-mail\.com|webdoxclm\.com|micarro\.ccu\.cl|ine\.(gob\.)?cl)$/;

/** Nos llevan los sueldos: no es de un cliente ni lo lee la IA. */
const CONTABILIDAD = /@financialaccountant\.cl$/;

/** Una dirección que nadie lee. */
const MAQUINA =
  /(^|[._+-])(no-?_?re(ply|sponder|spond\w*)|do-?not-?reply|donotreply|noresponder|notifica\w*|notification\w*|newsletter\w*|boletin\w*|marketing\w*|automated|alertas?|alerts?|reminders?|mailing|dte\w*|boleta\S*)([._+-]|@|$)/;

/** De ahí no lee nadie. */
export const esDeMaquina = (d: string): boolean =>
  MAQUINA.test(d.split('@')[0]) ||
  REBOTE.test(d) ||
  EMPRESAS_QUE_AVISAN.test(d);

const CURRICULUM =
  /curr[ií]cul|\bc\.?v\.?\b|postulaci[oó]n|\bpostul(o|ar)\b|busco (trabajo|empleo|pega)|pr[aá]ctica profesional/i;
const OFERTA =
  /nos presentamos|(le|les|te) (ofrezco|ofrecemos)|ofrecemos|presentar(le|les|te)? (a )?nuestr|nuestros (servicios|productos)|cat[aá]logo|lista de precios|seguidores|posicionamiento|\bseo\b|webinar|diplomado|workshop|clases? en vivo|horas (pr[aá]cticas )?en vivo|base de datos|lead generation|curso (gratis|online)/i;

/** Lo dice quien vende, y casi nunca quien quiere venir. Solo cuenta en un
 *  correo que no responde a uno nuestro. */
const VENDE =
  /una idea para (la|su|tu)|m[aá]s reservas|agend(ar|amos|emos) una (llamada|reuni[oó]n|demo)|\bdemo\b|software|nuestra plataforma|publicidad (en|para|de) (radio|medios|su|tu)|seguros? (de salud|compl[a-z]*ntario|colectivo)|oportunidad de inversi[oó]n|curso (taller|pr[aá]ctico|en vivo|de especializaci[oó]n)|taller (intensivo|en vivo|pr[aá]ctico|internacional)|ofrecer(le|les|te)|(quiero|queremos|para|gustar[ií]a) ofrecer|ofrece (sus?|mis?|nuestros?) |sus eventos|para sus clientes|revista|edici[oó]n del|un canal m[aá]s|\bIA\b|propuesta de plan|verificado|no (puede|puedes) (ver|visualizar)|canal de televisi[oó]n|the listing/i;

/** Responde a algo que le mandamos nosotros, Eventia o Aloha. */
const RESPONDE =
  /^\s*(re|rv|fwd?|res)\s*:.*(valle del sol|check-?in|reserva|cuota|pago|cotiza|factura|comprobante|horarios|confirmaci[oó]n)/i;

const LIBRES =
  /@(gmail|hotmail|outlook|yahoo|icloud|live|aol|gmx|proton(mail)?|mail)\./;
const EN_INGLES =
  /\b(hello|dear|hotel|rooms?|booking|reservation|would|like|please|thank|you|your|the|and|with|stay|i'm|regards)\b/gi;
const EN_CASTELLANO =
  /\b(hola|buen[ao]s|estimad[oa]s?|quisiera|caba[nñ]as?|gracias|saludos|para|personas|disponibilidad|valor|con|que|del|los|las)\b/gi;

/** De lo que habla quien quiere venir, ya vino o ya pagó. */
const NOS_BUSCA =
  /caba[nñ]a|reserv|alojamiento|alojar|hosped|hu[eé]sped|piscina|tinaja|disponib|cotiza|presupuesto|paseo|evento|matrimonio|cumplea[nñ]os|bautizo|licenciatura|graduaci[oó]n|jornada|sal[oó]n|estad[ií]a|noches?\b|almuerzo|desayuno|mascota|fin de semana|full ?day|adultos|ni[nñ]os|men[uú]\b|\d+ personas|comprobante|transferencia|abono|boleta|factura|reembolso|devoluci[oó]n|reclamo/i;

const cuenta = (r: RegExp, t: string) => t.match(r)?.length ?? 0;

/** La persona a quien se le contesta. */
export const quienEscribe = (c: CorreoLeido): string =>
  (c.responderA ?? c.de).trim().toLowerCase();

/** «Publicidad: …», «REVISTA …»: lo dice el asunto. */
const ASUNTO_DE_VENTA = /^\s*(publicidad|revista|propuesta de plan)\b/i;

export const clasificar = (c: CorreoLeido): Veredicto => {
  const de = c.de.trim().toLowerCase();
  const h = c.cabeceras;
  const todo = `${c.asunto}\n${c.texto}`;

  if (REBOTE.test(de) || h['x-failed-recipients'])
    return { clase: 'rebote', motivo: 'Un correo que no llegó' };
  if (traeClientes(de))
    return c.responderA && c.responderA.toLowerCase() !== de
      ? { clase: 'cliente', motivo: 'Formulario de la web' }
      : { clase: 'duda', motivo: 'Formulario sin el correo de la persona' };
  if (esNuestra(de)) return { clase: 'aviso', motivo: 'Lo mandamos nosotros' };
  if (PORTALES.test(de))
    return { clase: 'aviso', motivo: 'Es de un portal de reservas' };
  if (EMPRESAS_QUE_AVISAN.test(de))
    return { clase: 'aviso', motivo: 'Aviso automático' };
  if (CONTABILIDAD.test(de))
    return { clase: 'aviso', motivo: 'Es de la contabilidad' };
  if (/^\s*factura electr[oó]nica n[°º]/i.test(c.asunto))
    return { clase: 'aviso', motivo: 'La factura de un proveedor' };
  if (/^auto-/i.test(h['auto-submitted'] ?? '') || h['x-autoreply'])
    return { clase: 'aviso', motivo: 'Respuesta automática' };
  if (
    h['list-unsubscribe'] ||
    h['list-id'] ||
    /bulk|list|junk/i.test(h['precedence'] ?? '') ||
    Object.keys(h).some((k) => /^x-(campaign|mailchimp|sfmc|mc-)/.test(k))
  )
    return { clase: 'publicidad', motivo: 'Envío masivo' };
  if (MAQUINA.test(de.split('@')[0]))
    return { clase: 'aviso', motivo: 'Aviso automático' };
  if (RESPONDE.test(c.asunto))
    return { clase: 'cliente', motivo: 'Responde un correo nuestro' };
  if (CURRICULUM.test(todo))
    return { clase: 'duda', motivo: 'Parece alguien que busca trabajo' };
  if (ASUNTO_DE_VENTA.test(c.asunto) || OFERTA.test(todo) || VENDE.test(todo))
    return { clase: 'duda', motivo: 'Parece alguien que nos quiere vender' };
  // La estafa a hoteles: en inglés, desde un correo gratis.
  if (
    LIBRES.test(de) &&
    cuenta(EN_INGLES, todo) >= 4 &&
    cuenta(EN_CASTELLANO, todo) <= 1
  )
    return { clase: 'duda', motivo: 'En inglés, desde un correo gratis' };
  if (NOS_BUSCA.test(todo))
    return { clase: 'cliente', motivo: 'Pregunta o escribe por su visita' };
  return { clase: 'duda', motivo: 'No se entiende qué busca' };
};
