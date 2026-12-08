// LA REVISIÓN ANTES DEL ENVÍO (doc 13 §«La revisión de lo que lleva»;
// Felipe, 08-12-2026: «antes de enviar, que revise por si falta algo grave:
// se pidió desayuno y no hay desayuno, va un almuerzo sin proteína»).
//
// Nació de la C-833: se borró el plato de fondo del almuerzo del día 1 y la
// cotización llegó así al cliente. Reglas deterministas, sin IA (doc 13: el
// portero no usa un LLM). Qué es plato de fondo, guarnición o postre NO se
// adivina por el nombre: lo dicen las secciones del catálogo
// (`category_sections`), las mismas que ve el cotizador.
//
// Medido en producción el 08-12 sobre 365 servicios vendidos: el almuerzo
// lleva plato de fondo (Principal o Plato único) en el 94 %, la cena en el
// 96 %, el desayuno té o café y algo salado en el 99 %. Probado sobre las 76
// cotizaciones por enviar de ese día: pilló la C-833 y 7 más.
//
// GRAVE = la cotización no sale hasta corregirla o hasta que quien envía
// escriba por qué sale igual. AVISO = sale, con el aviso a la vista.

/** Categoría del catálogo → (id del servicio → nombre de su sección). */
export type SeccionesDelCatalogo = Map<string, Map<string, string>>;

type ItemDeCaja = {
  codigo?: string | number | null;
  id?: string | number | null;
  nombre?: string | null;
};
type Caja = {
  day?: number | string | null;
  category?: string | null;
  people?: number | string | null;
  audience?: string | null;
  items?: ItemDeCaja[] | null;
};
type Fijo = { nombre?: string | null; day?: number | string | null };

/** Lo que la revisión lee de la cotización. */
export type CotizacionARevisar = {
  event_date?: string | Date | null;
  event_end_date?: string | Date | null;
  people_count?: number | null;
  children_count?: number | null;
  observations?: string | null;
  comentario_interno?: string | null;
  items?: unknown;
};

export type RevisionDelServicio = { graves: string[]; avisos: string[] };

const PLATO_DE_FONDO = [
  'Principales',
  'Platos únicos',
  'Principal',
  'Plato unico',
];

/** La marca con que «✨ Crear con IA» separa sus notas del pedido. */
const MARCA_DE_LA_IA = '— Generada con IA';

/** Lo que pidió el cliente: Observaciones y el comentario interno hasta
 *  las notas de la IA (ahí habla de lo que llevaron otros clientes). */
export const pedidoDelCliente = (q: CotizacionARevisar): string =>
  `${q.observations ?? ''} ${(q.comentario_interno ?? '').split(MARCA_DE_LA_IA)[0]}`.toLowerCase();

/** 'YYYY-MM-DD' de la fecha guardada (medianoche UTC, como la hoja). */
const ymd = (f: string | Date | null | undefined): string | null => {
  if (!f) return null;
  const d = new Date(f);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
};
const masDias = (fecha: string, n: number): string => {
  const d = new Date(`${fecha}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const diasEntre = (a: string, b: string): number =>
  Math.round(
    (Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000,
  );
const ddmm = (fecha: string): string =>
  `${fecha.slice(8, 10)}-${fecha.slice(5, 7)}`;

/** Temporada de la noche (COMO_SE_ARMA): baja 01-03 a 31-08, media 01-09
 *  a 15-12, alta 16-12 a 28-02. */
export const temporadaDe = (fecha: string): 'baja' | 'media' | 'alta' => {
  const md = fecha.slice(5, 7) + fecha.slice(8, 10);
  if (md >= '0301' && md <= '0831') return 'baja';
  if (md >= '0901' && md <= '1215') return 'media';
  return 'alta';
};

/** Para comparar nombres de sección: sin tildes y en minúsculas. */
const sinTildes = (t: string): string =>
  t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

const DIAS = [
  'domingo',
  'lunes',
  'martes',
  'miércoles',
  'jueves',
  'viernes',
  'sábado',
];

/** Las comidas que el pedido puede nombrar y la caja que las cubre. */
const COMIDAS: Array<{
  nombre: string;
  dice: RegExp;
  caja: RegExp;
  alojamiento?: true;
}> = [
  { nombre: 'desayuno', dice: /desayuno/, caja: /desayuno/i },
  { nombre: 'almuerzo', dice: /almuerzo/, caja: /almuerzo|lunch box/i },
  { nombre: 'cena', dice: /\bcena\b/, caja: /^(cena|sernatur - cena)/i },
  { nombre: 'once', dice: /\bonce\b/, caja: /^once/i },
  { nombre: 'coffee', dice: /coffee|coffe\b/, caja: /coffee/i },
  {
    nombre: 'alojamiento',
    dice: /alojamiento|hospedaje|pernocta/,
    caja: /ingreso/i,
    alojamiento: true,
  },
];
/** «sin desayuno», «no incluye almuerzo», «en vez de once», «o cena»… */
const NEGACION =
  '(sin|no incluye|no quiere|no requiere|no va|quit\\S*|sac\\S*|elimin\\S*|en vez de|o) (el |la |los )?';

export function revisarServicios(
  q: CotizacionARevisar,
  secciones: SeccionesDelCatalogo,
  hoy: string,
): RevisionDelServicio {
  const graves: string[] = [];
  const avisos: string[] = [];
  const items = (q.items ?? {}) as {
    variable_services?: Caja[];
    fixed_services?: Fijo[];
  };
  const inicio = ymd(q.event_date);
  const finGuardado = ymd(q.event_end_date);
  const fin = finGuardado ?? inicio;
  const total = Number(q.people_count || 0);
  const ninos = Number(q.children_count || 0);
  const adultos = Math.max(0, total - ninos);

  const cajas = (items.variable_services ?? []).map((c) => {
    const categoria = String(c.category ?? '').trim();
    const delCatalogo = secciones.get(categoria);
    const lista = c.items ?? [];
    const secs = new Set<string>();
    let fuera = 0;
    for (const it of lista) {
      const s = delCatalogo?.get(String(it.codigo ?? it.id ?? ''));
      if (s) secs.add(s);
      else fuera++;
    }
    return {
      categoria,
      dia: Math.max(1, Number(c.day) || 1),
      personas: Number(c.people || 0),
      ninos: c.audience === 'ninos' || /niños/i.test(categoria),
      secs,
      fuera,
      cuantos: lista.length,
    };
  });
  // «Fijo (Té twinings, café, leche)» cuenta como «Fijo», y sin mirar
  // tildes ni mayúsculas («Platos unicos» del catálogo viejo del lab).
  const tiene = (secs: Set<string>, ...nombres: string[]) =>
    [...secs].some((s) =>
      nombres.some((n) => {
        const a = sinTildes(s);
        const b = sinTildes(n);
        return a === b || a.startsWith(`${b} `);
      }),
    );
  const enQueDia = (dia: number) =>
    inicio ? ` (${ddmm(masDias(inicio, dia - 1))})` : '';
  const nombreDe = (c: { categoria: string; dia: number }) =>
    `${c.categoria} del día ${c.dia}${enQueDia(c.dia)}`;

  // ---- Lo que lleva cada comida ----
  for (const c of cajas) {
    if (c.secs.size === 0) {
      // Todo fuera del catálogo actual: no se puede revisar por sección.
      if (
        c.cuantos > 0 &&
        !/^(extras|servicios paquetizados)/i.test(c.categoria)
      ) {
        avisos.push(
          `${nombreDe(c)}: sus servicios ya no están en el catálogo actual; revísala a mano.`,
        );
      }
      continue;
    }
    const comidaFuerte =
      /^(almuerzo|cena|sernatur - (almuerzo|cena))/i.test(c.categoria) ||
      c.categoria === 'Lunch box';
    if (comidaFuerte && !tiene(c.secs, ...PLATO_DE_FONDO)) {
      graves.push(
        `${nombreDe(c)} sin plato de fondo: falta un Principal o un Plato único.`,
      );
    }
    if (
      /desayuno/i.test(c.categoria) &&
      !/niños/i.test(c.categoria) &&
      !tiene(c.secs, 'Fijo', 'Bebestibles')
    ) {
      graves.push(`${nombreDe(c)} sin té, café ni jugo.`);
    }
    if (/desayuno/i.test(c.categoria) && !tiene(c.secs, 'Salado')) {
      graves.push(`${nombreDe(c)} sin nada salado (pan, huevo, jamón, queso).`);
    }
    if (/^once/i.test(c.categoria) && !tiene(c.secs, 'Fijos', 'Bebestibles')) {
      graves.push(`${nombreDe(c)} sin bebida.`);
    }
    if (/^once/i.test(c.categoria) && !tiene(c.secs, 'Salado', 'Dulce')) {
      graves.push(`${nombreDe(c)} sin nada para comer.`);
    }
    if (
      /^(almuerzo|cena)/i.test(c.categoria) &&
      !tiene(c.secs, 'Postres', 'Postre')
    ) {
      avisos.push(`${nombreDe(c)} sin postre.`);
    }
    if (
      ['Almuerzo', 'Cena'].includes(c.categoria) &&
      !tiene(c.secs, 'Ensaladas', 'Platos únicos')
    ) {
      avisos.push(`${nombreDe(c)} sin ensalada.`);
    }
    if (
      ['Almuerzo', 'Cena'].includes(c.categoria) &&
      tiene(c.secs, 'Principales') &&
      !tiene(c.secs, 'Guarniciones', 'Platos únicos')
    ) {
      avisos.push(`${nombreDe(c)}: el plato de fondo va sin guarnición.`);
    }
    if (c.fuera > 0 && !/^(extras|servicios paquetizados)/i.test(c.categoria)) {
      avisos.push(
        `${nombreDe(c)}: ${c.fuera} de ${c.cuantos} servicios ya no están en el catálogo actual; revísalos a mano.`,
      );
    }
  }

  // ---- Fechas y días ----
  const largo = inicio && fin ? diasEntre(inicio, fin) + 1 : 1;
  if (inicio && inicio < hoy)
    graves.push(`La fecha del evento (${ddmm(inicio)}) ya pasó.`);
  if (inicio && fin && fin < inicio) {
    graves.push(
      `La fecha de término (${ddmm(fin)}) queda antes que la de inicio (${ddmm(inicio)}).`,
    );
  } else {
    for (const c of cajas) {
      if (c.dia > largo)
        graves.push(
          `${c.categoria} en el día ${c.dia}, y el evento dura ${largo} día${largo === 1 ? '' : 's'}.`,
        );
    }
  }
  const vistas = new Map<string, number>();
  for (const c of cajas) {
    if (/^(extras|servicios)/i.test(c.categoria)) continue;
    const llave = `${c.categoria}|${c.dia}|${c.ninos}`;
    vistas.set(llave, (vistas.get(llave) ?? 0) + 1);
  }
  for (const [llave, n] of vistas) {
    if (n < 2) continue;
    const [categoria, dia] = llave.split('|');
    const texto = `${categoria} dos veces el día ${dia}${enQueDia(Number(dia))}.`;
    // Dos coffees en un día es lo normal: mañana y tarde.
    if (/coffee/i.test(categoria)) avisos.push(texto);
    else graves.push(texto);
  }

  // ---- Personas ----
  for (const c of cajas) {
    if (total > 0 && c.personas > total) {
      graves.push(
        `${nombreDe(c)} con ${c.personas} personas, y el evento es de ${total}.`,
      );
    } else if (
      !c.ninos &&
      !/(ingreso|extras)/i.test(c.categoria) &&
      c.personas < adultos
    ) {
      avisos.push(
        `${nombreDe(c)} con ${c.personas} personas, y los adultos son ${adultos}.`,
      );
    }
  }
  if (ninos > 0 && cajas.length > 0 && !cajas.some((c) => c.ninos)) {
    graves.push(`Hay ${ninos} niños y ninguna caja de niños.`);
  }
  if (cajas.length === 0) graves.push('No tiene comidas ni alojamiento.');

  // ---- Alojamiento y temporada ----
  const conAlojamiento = (dia: number) =>
    cajas.some((c) => c.dia === dia && c.secs.has('Alojamiento'));
  const desayunoDespues = cajas
    .filter(
      (c) =>
        /desayuno/i.test(c.categoria) &&
        c.dia >= 2 &&
        !conAlojamiento(c.dia - 1),
    )
    .map((c) => c.dia);
  if (desayunoDespues.length) {
    graves.push(
      `Desayuno del día ${Math.min(...desayunoDespues)} sin alojamiento la noche anterior.`,
    );
  }
  if (largo > 1 && !cajas.some((c) => c.secs.has('Alojamiento'))) {
    avisos.push(`Evento de ${largo} días sin alojamiento.`);
  }
  const ultimoConAlojamiento = cajas.find(
    (c) => c.secs.has('Alojamiento') && c.dia >= largo,
  );
  if (ultimoConAlojamiento && !(fin && inicio && fin < inicio)) {
    avisos.push(
      finGuardado && largo > 1
        ? `Alojamiento el día de salida (día ${ultimoConAlojamiento.dia}).`
        : `Hay alojamiento y la cotización no tiene fecha de salida: todo quedó en el día ${ultimoConAlojamiento.dia}.`,
    );
  }
  if (inicio) {
    for (const c of items.variable_services ?? []) {
      const dia = Math.max(1, Number(c.day) || 1);
      const noche = masDias(inicio, dia - 1);
      for (const it of c.items ?? []) {
        const m = /alojamiento temporada (alta|media|baja)/i.exec(
          it.nombre ?? '',
        );
        if (m && m[1].toLowerCase() !== temporadaDe(noche)) {
          graves.push(
            `«${it.nombre}» y la noche del ${ddmm(noche)} es temporada ${temporadaDe(noche)}.`,
          );
        }
      }
    }
    // ---- Día de la semana: la exclusividad ----
    for (const f of items.fixed_services ?? []) {
      const nombre = f.nombre ?? '';
      if (!/exclusiv/i.test(nombre)) continue;
      const fecha = masDias(inicio, Math.max(1, Number(f.day) || 1) - 1);
      const dow = new Date(`${fecha}T00:00:00Z`).getUTCDay();
      const finde = dow === 0 || dow >= 5;
      if (
        (/lunes a jueves/i.test(nombre) && finde) ||
        (/viernes a domingo/i.test(nombre) && !finde)
      ) {
        graves.push(`«${nombre}» y el ${ddmm(fecha)} es ${DIAS[dow]}.`);
      }
    }
  }

  // ---- Lo que pidió el cliente y no está ----
  const pedido = pedidoDelCliente(q);
  for (const k of COMIDAS) {
    const m = k.dice.exec(pedido);
    if (!m) continue;
    if (new RegExp(NEGACION + k.dice.source).test(pedido)) continue;
    const esta = cajas.some(
      (c) =>
        k.caja.test(c.categoria) &&
        (!k.alojamiento || c.secs.has('Alojamiento')),
    );
    if (esta) continue;
    const desde = Math.max(0, m.index - 35);
    const frase = pedido
      .slice(desde, m.index + m[0].length + 25)
      .replace(/\s+/g, ' ')
      .trim();
    graves.push(`Lo pidieron y no está: ${k.nombre} («…${frase}…»).`);
  }

  return { graves: [...new Set(graves)], avisos: [...new Set(avisos)] };
}
