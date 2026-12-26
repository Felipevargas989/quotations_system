// CHOQUES DE FECHA (Felipe, 18-10-2026; mapa 02 §5.6).
//
// "Cuando una cotización se cierra, debería dejar una alerta a revisar si
// la otra cotización se puede hacer o no (...) una alerta en rojo y yo pueda
// pinchar: no, hay que hacer una gestión; o sí se puede, puede continuar con
// esa fecha." Y sin atajo por evento: "va a depender de qué espacios se
// utilicen, qué horarios tengan (...) inclusive si fuera cabañas, puede
// coincidir con otro evento de cabañas". Cada par se revisa uno por uno.
//
// El choque se CALCULA, no se guarda: una cotización viva cuyas fechas se
// topan con las de una aceptada. Lo único que se guarda (migración 143) es
// lo que la persona decidió para ese par, con las fechas de ese momento: si
// cualquiera de las dos cambia de fecha, el aviso vuelve.
//
// Cada choque es un «Tope de calendario» desde el primer momento, con borde
// rojo, hasta que deje de existir. Felipe, 18-10, al ver el botón «Hay que
// gestionar»: "hay dos caminos: o se edita y se cancela, o se puede seguir;
// el paso del botón hay que gestionar está perdido". Se quitó: el tope mismo
// es la marca. Las salidas son cambiar la fecha o cerrar la cotización (el
// tope se va solo) o «Sí, puede seguir», la única decisión que se guarda.

import { ddmm } from '../seguimiento/elegibles';

/** Las vivas: todavía se pueden mover o descartar. */
export const ESTADOS_VIVOS_DEL_CHOQUE = [
  'solicitada',
  'enviada',
  'en_negociacion',
];

/** La única decisión que se guarda: «Sí, puede seguir». */
export type DecisionDelChoque = 'puede_seguir';

export type CotizacionDelChoque = {
  id: string;
  quotation_number: number;
  event_date: string | null;
  event_end_date: string | null;
  cliente: string | null;
  /** El recinto es solo de ella (`esExclusiva`). */
  exclusiva?: boolean;
  /** Es una estadía (`esEstadia`): puede convivir con una exclusiva. */
  estadia?: boolean;
};

export type DecisionGuardada = {
  quotation_id: string;
  aceptada_id: string;
  /** Las del laboratorio del 18-10 pueden decir «gestionar»: no sacan el
   *  tope. */
  decision: string;
  fechas_viva: string;
  fechas_aceptada: string;
};

export type AceptadaQueChoca = {
  id: string;
  numero: number;
  cliente: string | null;
  /** AAAA-MM-DD. */
  desde: string;
  hasta: string;
  exclusiva: boolean;
};

export type ChoqueDeFecha = {
  quotation_id: string;
  quotation_number: number;
  aceptada: AceptadaQueChoca;
  /** Por exclusividad no pueden ir juntas: no hay «Sí, puede seguir». */
  bloquea: boolean;
  /** Por qué no se puede aceptar mientras siga el tope; sin exclusividad de
   *  por medio, `null`: el tope avisa y no frena. */
  freno: string | null;
};

export type Rango = { desde: string; hasta: string };

/** Las fechas de una cotización. Sin fin, un día; un fin anterior al
 *  inicio (error de datos, como la 498) también cuenta como un día. */
export function rangoDe(q: {
  event_date: string | null;
  event_end_date: string | null;
}): Rango | null {
  if (!q.event_date) return null;
  const desde = q.event_date.slice(0, 10);
  const fin = q.event_end_date ? q.event_end_date.slice(0, 10) : desde;
  return { desde, hasta: fin < desde ? desde : fin };
}

/** "AAAA-MM-DD..AAAA-MM-DD": así se guardan las fechas de la decisión. */
export const textoDelRango = (r: Rango): string => `${r.desde}..${r.hasta}`;

/** La exclusividad del catálogo («Exclusividad Full», «Lun a Jue», «Vie a
 *  Dom (Empresas)»): un ítem de la foto de la cotización con ese nombre. */
export const tieneExclusividad = (items: unknown): boolean =>
  /exclusividad/i.test(JSON.stringify(items ?? ''));

/** El recinto es solo de ese evento: por el interruptor de la ficha
 *  (migración 282), que sirve cuando va incluida sin costo, o porque la
 *  exclusividad viene entre sus servicios. */
export const esExclusiva = (q: {
  exclusividad?: boolean | null;
  items?: unknown;
}): boolean => q.exclusividad === true || tieneExclusividad(q.items);

/** La estadía sale del tipo de evento («Estadía y Alimentación»). */
export const esEstadia = (tipo: string | null | undefined): boolean =>
  /estad[ií]a/i.test(tipo ?? '');

const TOPE_DE_DIAS_CERRADOS = 90;

/** Los días, desde hoy, en que el recinto es solo de un evento: AAAA-MM-DD,
 *  en orden y sin repetir. */
export function diasCerrados(
  aceptadas: {
    event_date: string | null;
    event_end_date: string | null;
    exclusividad?: boolean | null;
    items?: unknown;
  }[],
  hoy: string,
): string[] {
  const dias = new Set<string>();
  for (const a of aceptadas) {
    const r = esExclusiva(a) ? rangoDe(a) : null;
    if (!r) continue;
    let dia = r.desde < hoy ? hoy : r.desde;
    for (let i = 0; dia <= r.hasta && i < TOPE_DE_DIAS_CERRADOS; i++) {
      dias.add(dia);
      dia = new Date(Date.parse(dia) + 86_400_000).toISOString().slice(0, 10);
    }
  }
  return [...dias].sort().slice(0, TOPE_DE_DIAS_CERRADOS);
}

/** Los topes de calendario: cada viva con cada aceptada cuyas fechas se
 *  topan (desde hoy en adelante), menos los que ya se revisaron con «Sí,
 *  puede seguir» y esas mismas fechas. Primero los más próximos.
 *
 *  UN DÍA EXCLUSIVO ES DE UN SOLO EVENTO (doc 28 §82): si cualquiera de las
 *  dos es exclusiva, la otra solo puede ir si es una estadía, y ahí se
 *  pregunta con «Sí, puede seguir». Si es otro evento, no hay «puede
 *  seguir» que valga. */
export function choquesDe(p: {
  vivas: CotizacionDelChoque[];
  aceptadas: CotizacionDelChoque[];
  decisiones: DecisionGuardada[];
  /** AAAA-MM-DD de Chile. */
  hoy: string;
}): ChoqueDeFecha[] {
  const decididas = new Map(
    p.decisiones.map((d) => [`${d.quotation_id}|${d.aceptada_id}`, d]),
  );
  const choques: ChoqueDeFecha[] = [];
  for (const a of p.aceptadas) {
    const ra = rangoDe(a);
    if (!ra || ra.hasta < p.hoy) continue;
    for (const v of p.vivas) {
      if (v.id === a.id) continue;
      const rv = rangoDe(v);
      if (!rv || rv.hasta < p.hoy) continue;
      if (!(rv.desde <= ra.hasta && ra.desde <= rv.hasta)) continue;
      const d = decididas.get(`${v.id}|${a.id}`);
      const bloquea =
        (Boolean(a.exclusiva) && !v.estadia) ||
        (Boolean(v.exclusiva) && !a.estadia);
      if (
        !bloquea &&
        d &&
        d.decision === 'puede_seguir' &&
        d.fechas_viva === textoDelRango(rv) &&
        d.fechas_aceptada === textoDelRango(ra)
      ) {
        continue;
      }
      const aceptada: AceptadaQueChoca = {
        id: a.id,
        numero: a.quotation_number,
        cliente: a.cliente,
        desde: ra.desde,
        hasta: ra.hasta,
        exclusiva: Boolean(a.exclusiva),
      };
      choques.push({
        quotation_id: v.id,
        quotation_number: v.quotation_number,
        aceptada,
        bloquea,
        freno:
          a.exclusiva || v.exclusiva ? frenoAlAceptar(aceptada, bloquea) : null,
      });
    }
  }
  return choques.sort(
    (x, y) =>
      x.aceptada.desde.localeCompare(y.aceptada.desde) ||
      x.quotation_number - y.quotation_number ||
      x.aceptada.numero - y.aceptada.numero,
  );
}

/** «el 27-11» o «del 09-11 al 22-11». */
export const fechasDelTope = (a: { desde: string; hasta: string }): string =>
  a.desde === a.hasta
    ? `el ${ddmm(a.desde)}`
    : `del ${ddmm(a.desde)} al ${ddmm(a.hasta)}`;

/** «Santo Tomás (N° 481)». */
export const nombreDeLaAceptada = (a: AceptadaQueChoca): string =>
  `${a.cliente?.trim() ?? 'otro evento'} (N° ${a.numero})`;

/** Lo que lee quien intenta aceptarla. */
function frenoAlAceptar(a: AceptadaQueChoca, bloquea: boolean): string {
  const quien = `${nombreDeLaAceptada(a)}, ${fechasDelTope(a)}`;
  if (!bloquea) {
    const motivo = a.exclusiva
      ? `Esa fecha es exclusiva de ${quien}`
      : `Esta cotización lleva exclusividad y ya está alojado ${quien}`;
    return `${motivo}. Si pueden hacerse juntos, aprieta primero «Sí, puede seguir».`;
  }
  return a.exclusiva
    ? `Esa fecha es exclusiva de ${quien}: cambia la fecha o cierra esta cotización.`
    : `Esta cotización lleva exclusividad y ya está aceptado ${quien}: cambia la fecha o quita la exclusividad.`;
}

/** La línea de la bitácora de la cotización viva, sin cifras. */
export function notaDelChoque(a: AceptadaQueChoca): string {
  const fechas = fechasDelTope(a);
  return `Revisado el choque de fecha con la N° ${a.numero}${a.cliente ? ` (${a.cliente})` : ''}, aceptada ${fechas}${a.exclusiva ? ', con exclusividad' : ''}: puede seguir con su fecha.`;
}
