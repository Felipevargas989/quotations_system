import type { MotivoDeCierre } from '../motivos';
import { esAutomatica } from '../respuestas-automaticas';
import { atiendeBelia, horaEnChile } from '../sola/quien-atiende';
import type { Canal, Conversacion, Mensaje } from '../tipos';

// CUÁNDO SE CIERRA SOLO UN CHAT (doc 28 §51). Aquí solo se decide; quien
// recuerda y cierra es `cierra-sola.service.ts`.

const MINUTO = 60_000;
const HORA = 60 * MINUTO;
/** Tras despedirse, por si se acuerda de algo. */
export const DESPEDIDA_MS = 2 * HORA;
export const SILENCIO_MAXIMO_MS = 48 * HORA;
/** Desde el recordatorio: que alcance a leerlo. */
const TRAS_RECORDAR_MS = 24 * HORA;
const RECORDAR_MS = 20 * HORA;
/** Meta deja escribirle hasta las 24 horas de su último mensaje. */
const VENTANA_MS = 23.5 * HORA;
/** No se le insiste si recién le contestamos. */
const TRAS_RESPONDER_MS = 3 * HORA;
/** Se le escribe entre las 9:00 y las 21:00. */
const deDia = (t: number) => {
  const hora = horaEnChile(new Date(t));
  return hora >= 9 && hora < 21;
};

/** A las 20 horas; si cae de noche, a las 9:00 o, si ya no se podría
 *  escribirle, la noche anterior antes de las 21:00. */
export const cuandoRecordar = (cliente: number): number => {
  const ideal = cliente + RECORDAR_MS;
  for (let t = ideal; t < cliente + VENTANA_MS; t += 5 * MINUTO)
    if (deDia(t)) return t;
  let t = ideal;
  while (!deDia(t)) t -= 5 * MINUTO;
  return t;
};

type Chat = Pick<
  Conversacion,
  | 'estado'
  | 'ultimo_sentido'
  | 'ultimo_mensaje_en'
  | 'ultimo_del_cliente_en'
  | 'espera_equipo_en'
  | 'pospuesta_hasta'
  | 'recordado_en'
  | 'despedida_en'
  | 'etiquetas'
> & { algo_pendiente: boolean };

const compro = (c: Pick<Conversacion, 'etiquetas'>) =>
  !!c.etiquetas?.some(
    (e) => e === 'reservo_cabana' || e === 'evento_confirmado',
  );

export type LoQueToca = 'recordar' | { cerrar: MotivoDeCierre } | null;

export const queToca = (
  canal: Pick<Canal, 'activo' | 'belia' | 'cuando' | 'cierra_sola'>,
  c: Chat,
  ahora = Date.now(),
): LoQueToca => {
  if (
    !canal.activo ||
    !canal.cierra_sola ||
    c.estado === 'cerrada' ||
    // Espera a alguien del equipo, o alguien decidió verlo después.
    c.ultimo_sentido !== 'sale' ||
    c.espera_equipo_en ||
    c.pospuesta_hasta ||
    c.algo_pendiente ||
    !c.ultimo_mensaje_en
  )
    return null;
  const ultimo = Date.parse(c.ultimo_mensaje_en);
  const cliente = Date.parse(c.ultimo_del_cliente_en ?? '') || 0;
  const vale = (en: string | null) => !!en && Date.parse(en) > cliente;

  if (vale(c.despedida_en) && ahora - ultimo >= DESPEDIDA_MS)
    return { cerrar: compro(c) ? 'vendido' : 'consulta' };
  const recordado = vale(c.recordado_en);
  if (
    ahora - cliente >= SILENCIO_MAXIMO_MS &&
    ahora - ultimo >= (recordado ? TRAS_RECORDAR_MS : SILENCIO_MAXIMO_MS)
  )
    return { cerrar: compro(c) ? 'vendido' : 'no_respondio' };
  if (
    cliente &&
    !recordado &&
    !vale(c.despedida_en) &&
    !compro(c) &&
    atiendeBelia(canal, c, new Date(ahora)) &&
    deDia(ahora) &&
    ahora >= cuandoRecordar(cliente) &&
    ahora < cliente + VENTANA_MS &&
    ahora - ultimo >= TRAS_RESPONDER_MS
  )
    return 'recordar';
  return null;
};

/** Solo se pide lo que de verdad falta (§104): lo dice nuestra última pregunta. */
const RECUERDA_LA_CABANA = {
  todo: 'Hola 💛 ¿Siguen buscando cabaña? Cuéntennos qué días les acomodan y cuántos son, y les decimos qué nos queda libre.',
  dias: 'Hola 💛 ¿Siguen buscando cabaña? Cuéntennos qué días les acomodan y les decimos qué nos queda libre.',
  cuantos:
    'Hola 💛 ¿Siguen buscando cabaña? Cuéntennos cuántos serían y les decimos cuál les acomoda.',
  nada: 'Hola 💛 ¿Les acomoda la cabaña que les contamos? Si quieren, se la dejamos lista. Y si prefieren otros días, los vemos.',
};
export const esDeCabana = (texto: string) =>
  Object.values(RECUERDA_LA_CABANA).includes(texto);

const recuerdaLaCabana = (ultimo: string, vioValor: boolean) => {
  const preguntas = (ultimo.match(/¿[^?]*\?/g) ?? []).join(' ');
  // «¿Te sirve esa fecha?» no pide una: ya se le ofreció.
  const dias =
    /cu[aá]ndo|qu[eé] (?:otr[oa]s? )?(?:fecha|d[ií]a)|\botras? fecha/i.test(
      preguntas,
    );
  const cuantos = /cu[aá]nt[oa]s/i.test(preguntas);
  if (dias && cuantos) return RECUERDA_LA_CABANA.todo;
  if (dias) return RECUERDA_LA_CABANA.dias;
  if (cuantos) return RECUERDA_LA_CABANA.cuantos;
  return vioValor ? RECUERDA_LA_CABANA.nada : RECUERDA_LA_CABANA.todo;
};

/** Preguntar «¿alojar en cabaña, venir por el día o hacer un evento?» no es
 *  hablar de cabaña: el cliente todavía no dice qué busca (§96). */
const hablaDeCabana = (texto: string | null) =>
  /cabaña/i.test((texto ?? '').replace(/¿[^?]*por el d[ií]a[^?]*\?/gi, ''));

const hablaDelDia = (texto: string | null) =>
  /por el d[ií]a|\bentradas?\b|\bvendr[ií]an?\b/i.test(texto ?? '');

/** «del 15 al 18 de enero», «del 30 de enero al 2 de febrero». */
const deTalATal = (llegada: string, salida: string) => {
  const dia = (f: string, conMes: boolean) =>
    new Date(f).toLocaleDateString('es-CL', {
      timeZone: 'UTC',
      day: 'numeric',
      ...(conMes ? { month: 'long' } : {}),
    });
  const mismoMes = llegada.slice(0, 7) === salida.slice(0, 7);
  return `del ${dia(llegada, !mismoMes)} al ${dia(salida, true)}`;
};

const CUANTAS = ['', '', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete'];

/** Con sus fechas y el total que da Aloha en ese momento, solo si sigue libre
 *  (§85 y §96). */
export const recuerdaQueSigueLibre = (
  cabana: string,
  llegada: string,
  salida: string,
  total: number,
): string => {
  const noches = Math.round(
    (Date.parse(salida) - Date.parse(llegada)) / (24 * HORA),
  );
  const porCuantas =
    noches === 1 ? 'la noche' : `las ${CUANTAS[noches] ?? noches} noches`;
  return `Hola 💛 La ${cabana.toLowerCase()} ${deTalATal(llegada, salida)} sigue libre: $${total.toLocaleString('es-CL')} ${porCuantas}, con desayuno. ¿Se la dejamos lista?`;
};

/** Lo que se le escribe, o null si lo último nuestro no le pedía nada. Son
 *  textos fijos: no gastan IA ni pueden inventar un valor. */
export const recordatorio = (
  mensajes: Pick<
    Mensaje,
    'sentido' | 'texto' | 'autor' | 'autor_nombre' | 'estado'
  >[],
  etiquetas: Conversacion['etiquetas'],
  /** «N° 862 para el 17 de enero», si es una sola (§92). */
  cotizacion: string | null = null,
): string | null => {
  const nuestros = mensajes.filter(
    (m) => m.sentido === 'sale' && m.estado === 'enviado',
  );
  const ultimo = nuestros.at(-1);
  if (etiquetas?.includes('cotizacion_enviada'))
    return `Hola, ¿alcanzaron a ver la cotización${cotizacion ? ` ${cotizacion}` : ''}? Si quieren cambiar algo o tienen alguna duda, escríbannos por aquí.`;
  if (
    !ultimo ||
    !(
      /\?/.test(ultimo.texto ?? '') ||
      // Las de Meta piden los datos sin preguntar: «Cuéntanos cuántos son».
      (esAutomatica(ultimo) &&
        /cu[eé]nt[ae]nos|env[ií][ae]nos/i.test(ultimo.texto ?? ''))
    )
  )
    return null;
  // De qué se habló al final: a quien terminó preguntando por el día no se le
  // ofrece cabaña, ni cuenta el saludo que Meta manda a todos (§104).
  const recientes = nuestros.slice(-3).filter((m) => !esAutomatica(m));
  const tema = [...recientes]
    .reverse()
    .find((m) => hablaDeCabana(m.texto) || hablaDelDia(m.texto));
  return tema && hablaDeCabana(tema.texto)
    ? recuerdaLaCabana(
        ultimo.texto ?? '',
        recientes.some((m) => /\$\s?\d/.test(m.texto ?? '')),
      )
    : 'Hola, ¿les podemos ayudar con algo más de su consulta? Escríbannos por aquí y lo vemos.';
};
