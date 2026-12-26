import { esExclusiva } from 'src/quotations/choques/choques';
import { compromisoVivo } from 'src/quotations/seguimiento/elegibles';

// LOS TEXTOS DE LOS AVISOS AL EQUIPO (doc 28 §46). Puros: reciben lo leído y
// arman lo que se reenvía. El del día va a los grupos del complejo y nunca
// lleva montos; el de pendientes es interno.

export interface Estadia {
  reserva_id?: string;
  estado: string | null;
  numero: string | null;
  huesped: string | null;
  llegada: string | null;
  salida: string | null;
  noches?: number | null;
  adultos: number | null;
  saldo: number | null;
  moneda: string | null;
}

export interface EventoDelDia {
  quotation_number: number | null;
  event_date: string;
  event_end_date: string | null;
  people_count: number | null;
  children_count: number | null;
  observations: string | null;
  /** El recinto es solo de ese evento (migración 282). */
  exclusividad?: boolean | null;
  /** Lo cotizado: de aquí salen las comidas y las tinajas del evento. */
  items?: {
    fixed_services?: { nombre?: string; day?: number | null }[];
    variable_services?: {
      category?: string;
      day?: number | null;
      people?: number | null;
      audience?: string;
    }[];
  } | null;
  clients: { name: string } | null;
}

export interface ParaElDia {
  empresa: string;
  hoy: string;
  /** `null`: no se pudieron leer. Nunca se dice «no llega nadie» sin saber. */
  estadias: Estadia[] | null;
  /** Los de hoy y los que vienen, del más próximo al más lejano. */
  eventos: EventoDelDia[];
  notas: string[];
  /** `null`: no se pudieron leer. */
  tinajas: string[] | null;
}

const dia = (iso: string) => iso.slice(0, 10);

const enPalabras = (iso: string, o: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('es-CL', { ...o, timeZone: 'UTC' })
    .format(new Date(`${dia(iso)}T12:00:00Z`))
    .replace(',', '');

export const fechaLarga = (iso: string) =>
  enPalabras(iso, { weekday: 'long', day: 'numeric', month: 'long' });
const fechaCorta = (iso: string) =>
  enPalabras(iso, { weekday: 'long', day: 'numeric' });

export const cuantos = (n: number, uno: string, varios: string) =>
  `${n} ${n === 1 ? uno : varios}`;

const enPesos = (n: number) => `$${Math.round(n).toLocaleString('es-CL')}`;

const VIGENTES = new Set(['confirmed', 'checked_in', 'checked_out']);
export const vigentes = (estadias: Estadia[]) =>
  estadias.filter((e) => VIGENTES.has(e.estado ?? ''));

export const seccion = (titulo: string, lineas: string[]) =>
  lineas.length ? [`*${titulo}*`, ...lineas].join('\n') : '';
export const unir = (partes: string[]) =>
  partes.filter(Boolean).join('\n\n').slice(0, 4000);

/** Una línea por huésped: quien toma tres cabañas sale una vez. */
const porHuesped = (lista: Estadia[], cola: (e: Estadia) => string) => {
  const grupos = new Map<string, Estadia[]>();
  for (const e of lista) {
    const clave = `${e.huesped ?? ''}|${cola(e)}`;
    grupos.set(clave, [...(grupos.get(clave) ?? []), e]);
  }
  return [...grupos.values()].map((g) => {
    const numeros = g
      .map((e) => e.numero)
      .filter((n): n is string => Boolean(n))
      .sort((a, b) => Number(a) - Number(b));
    const cabana = numeros.length
      ? `${numeros.length === 1 ? 'Cabaña' : 'Cabañas'} ${numeros.join(', ')}`
      : 'Cabaña sin asignar';
    const personas = g.reduce((s, e) => s + (e.adultos ?? 0), 0);
    return `• ${cabana}: ${[
      g[0].huesped ?? 'Sin nombre',
      personas ? cuantos(personas, 'persona', 'personas') : '',
      cola(g[0]),
    ]
      .filter(Boolean)
      .join(', ')}`;
  });
};

/** Lo que se cobra no va a los grupos: esa frase no pasa. */
const DE_PLATA =
  /\$|descuent|valor|precio|pago|abono|saldo|factur|cobr|tarifa|cuota|presupuest/i;
export const sinPlata = (texto: string | null): string =>
  (texto ?? '')
    // Las marcas que deja Eventia: «[Desde formulario publico] ---».
    .replace(/\[[^\]]*\]|-{2,}/g, '\n')
    .split(/(?<=[.!?])\s+|\n+/)
    .map((f) => f.trim())
    .filter((f) => f && !DE_PLATA.test(f))
    .join(' ')
    .slice(0, 300);

const evento = (e: EventoDelDia) => {
  const ninos = e.children_count ?? 0;
  const obs = sinPlata(e.observations);
  return [
    `${e.clients?.name.trim() ?? 'Sin cliente'}, ${cuantos(e.people_count ?? 0, 'persona', 'personas')}${
      ninos ? ` (${cuantos(ninos, 'niño', 'niños')})` : ''
    }`,
    obs,
  ]
    .filter(Boolean)
    .join('. ');
};

export const esDeHoy = (e: EventoDelDia, hoy: string) =>
  dia(e.event_date) <= hoy && dia(e.event_end_date ?? e.event_date) >= hoy;

export const llegadasDe = (estadias: Estadia[], hoy: string) =>
  vigentes(estadias).filter((e) => e.llegada === hoy);

/** 1 · El aviso del día, para reenviar a los grupos. */
export function avisoDelDia(d: ParaElDia): string {
  const llegan = d.estadias && llegadasDe(d.estadias, d.hoy);
  const salen =
    d.estadias && vigentes(d.estadias).filter((e) => e.salida === d.hoy);
  const personas = llegan?.reduce((s, e) => s + (e.adultos ?? 0), 0) ?? 0;
  const hoy = d.eventos.filter((e) => esDeHoy(e, d.hoy));
  const proximo = d.eventos.find((e) => dia(e.event_date) > d.hoy);
  return unir([
    `*${d.empresa} · ${fechaLarga(d.hoy)}*`,
    seccion(
      'Recinto cerrado al público',
      hoy
        .filter(esExclusiva)
        .map(
          (e) => `Hoy es solo para ${e.clients?.name.trim() ?? 'un evento'}.`,
        ),
    ),
    !llegan
      ? '*Cabañas*\nNo se pudieron leer: revísalas en Aloha.'
      : llegan.length
        ? seccion(
            `Llegan hoy: ${cuantos(llegan.length, 'cabaña', 'cabañas')}, ${cuantos(personas, 'persona', 'personas')}`,
            porHuesped(llegan, (e) =>
              e.salida ? `hasta el ${fechaCorta(e.salida)}` : '',
            ),
          )
        : '*Llegan hoy*\nNo llegan cabañas.',
    salen?.length
      ? seccion(
          `Salen hoy: ${cuantos(salen.length, 'cabaña', 'cabañas')}`,
          porHuesped(salen, () => ''),
        )
      : '',
    hoy.length
      ? seccion(
          'Eventos de hoy',
          hoy.map((e) => `• ${evento(e)}`),
        )
      : '*Eventos de hoy*\nNo hay eventos.',
    seccion(
      'Tinajas de hoy',
      !d.tinajas
        ? ['No se pudieron leer: revísalas en Aloha.']
        : // Las que se arriendan solas en «Espacios» no las entrega Aloha.
          [
            ...(d.tinajas.length ? d.tinajas : ['No hay en las reservas.']),
            'Revisa también Espacios en Aloha.',
          ],
    ),
    seccion(
      'Observaciones de hoy',
      d.notas
        .map(sinPlata)
        .filter(Boolean)
        .map((n) => `• ${n}`),
    ),
    proximo
      ? `*Próximo evento*\n${fechaLarga(proximo.event_date)}: ${evento(proximo)}`
      : '',
  ]);
}

/** El resumen en una línea: cabe en la plantilla de Meta. */
export const resumenDelDia = (d: ParaElDia): string =>
  [
    d.estadias
      ? cuantos(
          llegadasDe(d.estadias, d.hoy).length,
          'cabaña llega',
          'cabañas llegan',
        )
      : '',
    cuantos(
      d.eventos.filter((e) => esDeHoy(e, d.hoy)).length,
      'evento',
      'eventos',
    ),
  ]
    .filter(Boolean)
    .join(' y ');

export interface Viva {
  id: string;
  quotation_number: number | null;
  quotation_status: string;
  event_date: string | null;
  clients: { name: string } | null;
}
export interface NotaConFecha {
  quotation_id: string;
  created_at: string;
  tipo: string | null;
  note: string | null;
  next_contact_date: string | null;
  next_contact_done_at: string | null;
}

/** Con el próximo contacto vencido y el evento por delante, lo más próximo
 *  primero. */
export const atrasados = (vivas: Viva[], notas: NotaConFecha[], hoy: string) =>
  vivas
    .filter((q) => {
      const c = compromisoVivo(
        notas.filter((n) => n.quotation_id === q.id) as never,
      );
      return (
        q.quotation_status !== 'solicitada' &&
        !!c?.next_contact_date &&
        dia(c.next_contact_date) < hoy
      );
    })
    .sort((a, b) => (a.event_date ?? '9').localeCompare(b.event_date ?? '9'));

export const CONTINGENCIAS = [
  'Visita',
  'Devolución',
  'Cliente molesto',
  'Cambio o anulación',
  'Problema con un pago',
  'Huésped con un problema',
  'Otra urgencia',
] as const;
type Contingencia = (typeof CONTINGENCIAS)[number];

export interface CorreoPorResolver {
  de: string;
  que: string;
  /** Es de resolver hoy, y de qué clase. */
  contingencia: Contingencia | null;
}
export interface ChatPorResolver {
  nombre: string;
  que: string;
  contingencia: Contingencia | null;
}

export /** «jueves 24 de diciembre», y en el de la tarde su hora. */
const cuando = (hoy: string, hora?: number): string =>
  fechaLarga(hoy) + (hora ? `, ${hora}:00` : '');

interface ParaPendientes {
  hoy: string;
  /** Solo el de la tarde: para no confundirlo con el de la mañana. */
  hora?: number;
  estadias: Estadia[] | null;
  vivas: Viva[];
  notas: NotaConFecha[];
  comprobantes: number;
  chats: Pick<ChatPorResolver, 'nombre' | 'que'>[];
  /** `null`: no se pudieron leer. */
  correos: Pick<CorreoPorResolver, 'de' | 'que'>[] | null;
}

const NOMBRADAS = 5;
const conResto = (lineas: string[]) =>
  lineas.length > NOMBRADAS
    ? [
        ...lineas.slice(0, NOMBRADAS),
        `• y ${cuantos(lineas.length - NOMBRADAS, 'más', 'más')}`,
      ]
    : lineas;

const cotizacion = (q: Viva) =>
  `• N° ${q.quotation_number ?? 's/n'}, ${q.clients?.name.trim() ?? 'sin cliente'}${
    q.event_date ? `, ${ddmm(q.event_date)}` : ''
  }`;
const ddmm = (iso: string) => `${iso.slice(8, 10)}-${iso.slice(5, 7)}`;

/** 2 · Lo pendiente del equipo. Interno: lleva montos. */
export function avisoDePendientes(d: ParaPendientes): string {
  const cobrar = llegadasDe(d.estadias ?? [], d.hoy).filter(
    (e) => (e.saldo ?? 0) > 0 && (e.moneda ?? 'CLP') === 'CLP',
  );
  const sinEnviar = d.vivas.filter((q) => q.quotation_status === 'solicitada');
  const tarde = atrasados(d.vivas, d.notas, d.hoy);
  const partes = [
    seccion(
      `Chats por atender: ${d.chats.length}`,
      d.chats.length
        ? conResto(d.chats.map((c) => `• ${c.nombre}: ${c.que}`))
        : [],
    ),
    seccion(
      'Por cobrar al llegar',
      cobrar.map(
        (e) =>
          `• Cabaña ${e.numero ?? 'sin asignar'}, ${e.huesped ?? 'sin nombre'}: ${enPesos(e.saldo ?? 0)}`,
      ),
    ),
    sinEnviar.length
      ? seccion(
          `Cotizaciones sin enviar: ${sinEnviar.length}`,
          conResto(sinEnviar.map(cotizacion)),
        )
      : '',
    tarde.length
      ? seccion(
          `Seguimientos atrasados: ${tarde.length}`,
          conResto(tarde.map(cotizacion)),
        )
      : '',
    d.comprobantes
      ? `*Comprobantes por revisar: ${d.comprobantes}*\nEstán en Post-Venta.`
      : '',
    d.correos === null
      ? '*Correos por resolver*\nNo se pudieron leer.'
      : d.correos.length
        ? seccion(
            `Correos por resolver: ${d.correos.length}`,
            conResto(d.correos.map((c) => `• ${c.de}: ${c.que}`)),
          )
        : '',
  ].filter((p, i) => p && !(i === 0 && !d.chats.length));
  return unir([
    `*Pendientes del equipo · ${cuando(d.hoy, d.hora)}*`,
    ...(partes.length ? partes : ['No hay nada pendiente.']),
  ]);
}

/** 5 · Lo que alguien tiene que resolver hoy. Sin montos. */
export function avisoDeContingencias(d: {
  hoy: string;
  hora?: number;
  chats: ChatPorResolver[];
  correos: CorreoPorResolver[] | null;
}): string {
  const todas = [
    ...d.chats.map((c) => ({ ...c, quien: `${c.nombre}, por chat` })),
    ...(d.correos ?? []).map((c) => ({ ...c, quien: `${c.de}, por correo` })),
  ];
  const partes = CONTINGENCIAS.map((clase) =>
    seccion(
      clase,
      todas
        .filter((c) => c.contingencia === clase)
        .map((c) => `• ${c.quien}: ${c.que}`),
    ),
  ).filter(Boolean);
  return unir([
    `*Contingencias · ${cuando(d.hoy, d.hora)}*`,
    ...(partes.length ? partes : ['No hay ninguna.']),
    d.correos ? '' : '*Correos*\nNo se pudieron leer.',
  ]);
}

const CANALES: Record<string, string> = {
  messenger: 'Messenger',
  instagram: 'Instagram',
  whatsapp: 'WhatsApp',
};

/** 3 · Un chat que quedó para una persona. */
export const avisoDeChat = (c: {
  nombre: string;
  canal: string;
  que: string;
}): string =>
  [
    `*Chat por atender: ${c.nombre}, por ${CANALES[c.canal] ?? 'el chat'}*`,
    `Qué necesita: ${c.que}`,
    'Se responde en Eventia, en Comunicaciones.',
  ].join('\n');

/** Las variables de una plantilla no aceptan saltos de línea. */
export const enUnaLinea = (texto: string, tope = 200): string => {
  const limpio = texto.replace(/\s+/g, ' ').trim();
  return limpio.length > tope ? `${limpio.slice(0, tope - 1)}…` : limpio;
};

/** Qué pidió el teléfono del equipo, con el botón o escribiéndolo. */
export const queAvisoPide = (
  texto: string | null,
): 'todo' | 'pendientes' | 'contingencias' | 'restaurante' | null => {
  const t = (texto ?? '').trim().toLowerCase();
  if (/^(ver )?pendientes\b/.test(t)) return 'pendientes';
  if (/^(ver )?contingencias?\b/.test(t)) return 'contingencias';
  if (/^(ver )?restaurante?\b/.test(t)) return 'restaurante';
  return /^(ver )?avisos?\b/.test(t) ? 'todo' : null;
};
