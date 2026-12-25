import type { DetalleDeReserva } from 'src/aloha/conector/en-la-casa';
import {
  cuantos,
  esDeHoy,
  fechaLarga,
  seccion,
  sinPlata,
  unir,
  vigentes,
  type Estadia,
  type EventoDelDia,
} from './textos';

// LAS TINAJAS Y EL RESTAURANTE (doc 28 §56). Puros. Las cabañas salen de
// Aloha y los eventos de Eventia. Sin montos: se reenvían a los grupos.

const DIA_MS = 86_400_000;
export const diaSiguiente = (iso: string) =>
  new Date(Date.parse(iso) + DIA_MS).toISOString().slice(0, 10);

const MESES = 'ene feb mar abr may jun jul ago sep oct nov dic'.split(' ');
const dos = (n: number | string) => String(n).padStart(2, '0');

/** El día que dice la nota («07 de dic», «26-12»), si es de la estadía, y la
 *  nota sin él: «26-12» no es una hora. */
const diaDeLaNota = (
  nota: string,
  e: Estadia,
): { dia: string | null; resto: string } => {
  const nada = { dia: null, resto: nota };
  const m =
    /\b(\d{1,2})\s*(?:de\s+)?(ene|feb|mar|abr|may|jun|jul|ago|sep|oct|nov|dic)/i.exec(
      nota,
    );
  const n = /\b(\d{1,2})[/-](\d{1,2})\b/.exec(nota);
  const mmdd = m
    ? `${dos(MESES.indexOf(m[2].toLowerCase()) + 1)}-${dos(m[1])}`
    : n
      ? `${dos(n[2])}-${dos(n[1])}`
      : null;
  if (!mmdd || !e.llegada || !e.salida) return nada;
  for (let d = e.llegada; d <= e.salida; d = diaSiguiente(d))
    if (d.endsWith(mmdd))
      return { dia: d, resto: nota.replace((m ?? n)![0], ' ') };
  return nada;
};

/** Se usan de 15:00 a 23:00: «7 a 9» es de la tarde. */
const deTarde = (h: string) => (Number(h) < 12 ? Number(h) + 12 : Number(h));
const horarioDe = (nota: string): string | null => {
  const r =
    /\b(\d{1,2})(?::(\d{2}))?\s*(?:pm|hrs?|horas)?\s*(?:a|-|hasta)\s*(?:las\s+)?(\d{1,2})(?::(\d{2}))?\b(?!\s*(?:personas|pers|pax|-))/i.exec(
      nota,
    );
  if (r && deTarde(r[1]) < deTarde(r[3]) && deTarde(r[3]) <= 24)
    return `${deTarde(r[1])}:${r[2] ?? '00'} a ${deTarde(r[3])}:${r[4] ?? '00'}`;
  const una = /\ba las?\s+(\d{1,2})(?::(\d{2}))?/i.exec(nota);
  return una && deTarde(una[1]) <= 23
    ? `desde las ${deTarde(una[1])}:${una[2] ?? '00'}`
    : null;
};

const TINAJA = /tinaja/i;
const TABLA = /tabl(a|ita)|picoteo/i;
const donde = (e: Estadia) =>
  `${e.numero ? `Cabaña ${e.numero}` : 'Cabaña sin asignar'}, ${e.huesped ?? 'sin nombre'}`;

const deLaReserva = (
  e: Estadia,
  d: DetalleDeReserva,
  hoy: string,
): string | null => {
  const cargos = d.cargos.filter((c) => TINAJA.test(c.que));
  const nota = (d.nota ?? '')
    .split(/(?<=[.!?])\s+|\n+/)
    .filter((f) => TINAJA.test(f))
    .join(' ');
  if (!cargos.length && !nota) return null;
  const { dia: anotado, resto } = diaDeLaNota(nota, e);
  const dias = anotado
    ? [anotado]
    : cargos.length
      ? cargos.map((c) => c.dia ?? hoy)
      : e.noches === 1 && e.llegada
        ? [e.llegada]
        : null;
  if (dias && !dias.includes(hoy)) return null;
  return `• ${donde(e)}: ${[
    horarioDe(resto) ?? 'sin hora, hay que confirmarla',
    TABLA.test(nota) || cargos.some((c) => TABLA.test(c.que))
      ? 'con tabla'
      : '',
    dias ? '' : 'confirmar el día',
  ]
    .filter(Boolean)
    .join(', ')}`;
};

const diaDelEvento = (e: EventoDelDia, fecha: string) =>
  Math.round(
    (Date.parse(fecha) - Date.parse(e.event_date.slice(0, 10))) / DIA_MS,
  ) + 1;

/** Las tinajas de hoy. `null`: no se pudo leer Aloha. */
export function tinajasDeHoy(
  estadias: Estadia[] | null,
  detalles: DetalleDeReserva[] | null,
  eventos: EventoDelDia[],
  hoy: string,
): string[] | null {
  if (!estadias || !detalles) return null;
  return [
    ...enLaCasa(estadias, hoy).flatMap((e) => {
      const d = detalles.find((x) => x.id === e.reserva_id);
      return (d && deLaReserva(e, d, hoy)) || [];
    }),
    ...eventos
      .filter((e) => esDeHoy(e, hoy))
      .flatMap((e) =>
        (e.items?.fixed_services ?? [])
          .filter(
            (f) =>
              TINAJA.test(f.nombre ?? '') &&
              (!f.day || f.day === diaDelEvento(e, hoy)),
          )
          .map((f) => `• Evento ${e.clients?.name.trim()}: ${f.nombre}`),
      ),
  ];
}

/** Los que están ese día: también los que llegan y los que se van. */
export const enLaCasa = (estadias: Estadia[], dia: string) =>
  vigentes(estadias).filter(
    (e) => (e.llegada ?? '9') <= dia && (e.salida ?? '') >= dia,
  );

/** Los que durmieron ahí la noche antes: toman desayuno ese día, y almuerzo
 *  si su tarifa lo trae (desde el día siguiente a la llegada, y el último el
 *  día de salida). */
export const amanecen = (estadias: Estadia[], dia: string) =>
  enLaCasa(estadias, dia).filter((e) => (e.llegada ?? '9') < dia);

/** Lo que la cocina tiene que saber de una cabaña: «el desayuno será llevado
 *  a la cabaña», una alergia. */
const DE_COCINA = /desayun|almuerz|al[eé]rgi|cel[ií]ac|vegan|vegetarian/i;

/** Las cabañas que cerró un evento: lo que comen va en su cotización. */
const DE_UN_EVENTO = /eventia/i;
const COMIDAS: [string, RegExp][] = [
  ['Desayunos', /^desayuno/i],
  ['Almuerzos', /^almuerzo/i],
  ['Onces', /^once/i],
  ['Cenas', /^cena/i],
  ['Coffee y cóctel', /^coffee/i],
  ['Snacks', /^snack/i],
  ['Lunch box', /^lunch/i],
];

export interface ParaElRestaurante {
  /** El día que se cocina. */
  dia: string;
  estadias: Estadia[] | null;
  detalles: DetalleDeReserva[] | null;
  eventos: EventoDelDia[];
}

/** 4 · Cuántas comidas hay mañana, para reenviar al restaurante. */
export function avisoDelRestaurante(d: ParaElRestaurante): string {
  const cabanas = amanecen(d.estadias ?? [], d.dia)
    .sort((a, b) => Number(a.numero ?? 99) - Number(b.numero ?? 99))
    .map((e) => ({ e, d: d.detalles?.find((x) => x.id === e.reserva_id) }))
    .filter((x) => !DE_UN_EVENTO.test(x.d?.tarifa ?? ''));
  const eventos = d.eventos.filter((e) => esDeHoy(e, d.dia));
  const lineas = (comida: string, regla: RegExp) => [
    ...cabanas
      .filter(
        ({ d: x }) =>
          comida === 'Desayunos' ||
          (comida === 'Almuerzos' && /almuerzo/i.test(x?.tarifa ?? '')),
      )
      .map(({ e, d: x }) => ({
        quien: donde(e),
        cuantos: (e.adultos ?? 0) + (x?.ninos ?? 0),
        ninos: x?.ninos ?? 0,
      })),
    ...eventos.flatMap((e) => {
      const cajas = (e.items?.variable_services ?? []).filter(
        (c) =>
          regla.test(c.category ?? '') &&
          (c.day || 1) === diaDelEvento(e, d.dia),
      );
      if (!cajas.length) return [];
      // Una misma comida puede ir en dos cajas para la misma gente.
      const tope = e.people_count || Infinity;
      const suma = (l: typeof cajas) =>
        l.reduce((s, c) => s + (c.people ?? 0), 0);
      return [
        {
          quien: `Evento ${e.clients?.name.trim() ?? 'sin cliente'}`,
          cuantos: Math.min(suma(cajas), tope),
          ninos: Math.min(
            suma(cajas.filter((c) => c.audience === 'ninos')),
            e.children_count || Infinity,
          ),
        },
      ];
    }),
  ];
  const comidas = COMIDAS.map(([comida, regla]) => {
    const l = lineas(comida, regla);
    return l.length
      ? seccion(
          `${comida}: ${l.reduce((s, x) => s + x.cuantos, 0)}`,
          l.map(
            (x) =>
              `• ${x.quien}: ${x.cuantos}${x.ninos ? ` (${cuantos(x.ninos, 'niño', 'niños')})` : ''}`,
          ),
        )
      : '';
  }).filter(Boolean);
  const falta = !d.estadias
    ? '*Cabañas*\nNo se pudieron leer: falta sumar sus desayunos y almuerzos. Míralos en Aloha.'
    : !d.detalles && cabanas.length
      ? '*Almuerzos de cabañas*\nNo se pudieron leer: revísalos en Aloha.'
      : '';
  return unir([
    `*Restaurante · mañana ${fechaLarga(d.dia)}*`,
    ...comidas,
    seccion(
      'Notas',
      cabanas.flatMap(({ e, d: x }) =>
        (x?.nota ?? '')
          .split(/(?<=[.!?])\s+|\n+/)
          .filter((f) => DE_COCINA.test(f) && sinPlata(f))
          .map((f) => `• ${donde(e)}: ${sinPlata(f)}`),
      ),
    ),
    falta || (comidas.length ? '' : 'No hay desayunos ni almuerzos.'),
  ]);
}
