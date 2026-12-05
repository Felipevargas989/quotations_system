import type { Asignacion } from "../../types/people.types";
import { formatFechaEvento } from "../../utils/dates";
import type { PorPersona } from "./porPersona";

// Vivía dentro de NominaTab; salió el 05-12-2026 (doc 10 §22) cuando el
// pago uno a uno pasó a su propio archivo y los dos lo usan.
const clp = (n: number) => "$" + Math.round(n || 0).toLocaleString("es-CL");
const iso = (v: string | null | undefined) => (v ? String(v).slice(0, 10) : "");

/**
 * EL DESGLOSE DE LO QUE SE LE PAGA A UNA PERSONA (Felipe, 17-08): fecha
 * en largo, evento por cliente o Staff, cargo, jornadas aparte de
 * propinas con su subtotal, y el total. Es UNA pieza para el pago uno a
 * uno y para el "detalle" de la tabla: dos copias se habrían separado.
 */
export default function DesgloseDePago({
  p,
  nombreEvento,
  etiquetaTotal,
}: {
  readonly p: PorPersona;
  readonly nombreEvento: (qid: string | null) => string;
  readonly etiquetaTotal: string;
}) {
  const fecha = (d: string | null | undefined) => {
    const dia = iso(d);
    if (!dia) return "sin fecha";
    const t = formatFechaEvento(dia, "largo"); // "miércoles 15 de agosto de 2026"
    return t.charAt(0).toUpperCase() + t.slice(1);
  };
  const porFecha = (xs: readonly Asignacion[]) =>
    xs.slice().sort((a, b) => iso(a.day).localeCompare(iso(b.day)));
  const fila = (a: Asignacion, monto: number, k: string) => (
    <li key={k} className="flex items-baseline justify-between gap-3 py-1.5">
      <span className="min-w-0">
        <span className="block text-sm text-gray-900">{fecha(a.day)}</span>
        <span className="block text-xs text-gray-500 truncate">
          {nombreEvento(a.quotation_id)}
          {a.management_resources?.name && ` · ${a.management_resources.name}`}
        </span>
      </span>
      <span className="tabular-nums text-sm text-gray-900 whitespace-nowrap">
        {clp(monto)}
      </span>
    </li>
  );
  const seccion = (
    titulo: string,
    subtotal: number,
    xs: readonly Asignacion[],
    monto: (a: Asignacion) => number,
    prefijo: string,
  ) => (
    <section className="mt-4">
      {/* LA SECCIÓN COMO BANDA (Felipe, 25-08: "es un número quizás muy
          pequeño y no está marcada bien la sección"): mismo lenguaje que
          el modal de compras — banda con el subtotal en grande. */}
      <h4 className="flex items-center justify-between bg-gray-100 rounded-md px-2.5 py-1.5">
        <span className="text-xs font-bold uppercase tracking-wide text-gray-600">
          {titulo}
        </span>
        <span className="tabular-nums text-sm font-semibold text-gray-900">
          {clp(subtotal)}
        </span>
      </h4>
      <ul className="divide-y divide-gray-100 mt-1 px-1">
        {porFecha(xs).map((a) =>
          fila(a, monto(a), `${prefijo}-${String(a.id)}`),
        )}
      </ul>
    </section>
  );
  const total = p.totalJornada + p.totalPropina;
  return (
    <>
      {p.totalJornada > 0 &&
        seccion(
          "Jornadas",
          p.totalJornada,
          p.jornadas,
          (a) => Number(a.amount ?? 0),
          "j",
        )}
      {p.totalPropina > 0 &&
        seccion(
          "Propinas",
          p.totalPropina,
          p.propinas,
          (a) => Number(a.tip_amount ?? 0),
          "p",
        )}
      <div className="mt-4 pt-3 border-t-2 border-gray-300 flex items-center justify-between">
        <span className="font-bold text-gray-900">{etiquetaTotal}</span>
        <span className="text-lg font-bold text-gray-900 tabular-nums">
          {clp(total)}
        </span>
      </div>
    </>
  );
}
