import { Check, Search } from "lucide-react";
import { formatoHoras } from "../../components/inputs";
import type { Asignacion } from "../../types/people.types";
import { nombreCorto } from "./hojaDelDia";
import { CeldasDeTareas } from "./TareasDelPlan";
import { pagoDelDia, pesos } from "./eventosDeLaSabana";
import { horasDe, type GrupoDeCargo } from "./planPorCargo";

// LA TABLA DEL PLAN DEL DÍA, POR CARGO (Felipe, 10-12-2026, doc 10 §25)
//
// Una sola tabla con toda la gente del día, agrupada por cargo (toda la
// cocina junta, todos los garzones juntos…). El cargo es el título del
// grupo; el evento, una etiqueta chica en cada fila. En la pantalla:
// persona · evento · tipo · horario · horas · tarea AM · tarea PM ·
// estado · pago. En la hoja: persona · evento · horario · colación ·
// tarea AM · tarea PM · llegó (`data-solo-hoja`, `data-no-imprimir`,
// `data-dinero`; ver utils/imprimirHoja).
//
// Cada cargo es un <tbody data-bloque-hoja>: al imprimir salta entero a
// la hoja siguiente si no cabe, como antes cada evento.

/** Lo que la fila necesita saber de un evento: su número y su cliente. */
export interface EventoDeLaFila {
  readonly numero: number;
  readonly cliente: string;
}

/** Las columnas que se ven en la pantalla. El título de cada cargo las
 *  cruza todas; en la hoja son 7 y `imprimirHoja` lo ajusta solo
 *  (`data-ancho-completo`): con columnas de más, la hoja de anchos fijos
 *  le quitaba el espacio a la persona (medido en el lab, 10-12-2026). */
const EN_PANTALLA = 9;

/** El evento de la fila: píldora verde en la pantalla (el verde de los
 *  eventos en la sábana), texto «#703» en la hoja. */
function EtiquetaDeEvento({
  evento,
}: {
  readonly evento: EventoDeLaFila | undefined;
}) {
  if (!evento) return null;
  return (
    <>
      <span
        data-no-imprimir
        title={evento.cliente}
        className="inline-block rounded-full bg-emerald-50 px-1.5 text-xs font-medium tabular-nums text-emerald-700 whitespace-nowrap"
      >
        #{evento.numero}
      </span>
      <span
        data-solo-hoja
        data-numero-evento
        className="hidden tabular-nums whitespace-nowrap"
      >
        #{evento.numero}
      </span>
    </>
  );
}

const colacion = (a: Asignacion) =>
  a.person_id == null
    ? ""
    : a.break_minutes === 60
      ? "1 h"
      : a.break_minutes === 30
        ? "30 min"
        : a.break_minutes
          ? `${String(a.break_minutes)} min`
          : "—";

export default function TablaPorCargo({
  grupos,
  eventos,
  conSubtotal = true,
}: {
  readonly grupos: readonly GrupoDeCargo[];
  /** id del evento → su número y cliente. */
  readonly eventos: ReadonlyMap<string, EventoDeLaFila>;
  /** El subtotal de cada cargo. Los huérfanos no lo llevan: no suman. */
  readonly conSubtotal?: boolean;
}) {
  if (grupos.length === 0) {
    return (
      <p className="text-sm text-amber-700">Sin gente asignada este día.</p>
    );
  }
  const eventoDe = (q: string | null) =>
    q === null ? undefined : eventos.get(String(q));

  return (
    // `data-tabla-gente` y `data-hoja-col`: en la hoja, anchos fijos para
    // que las tareas tengan su espacio (imprimirHoja, 05-12-2026).
    <table data-tabla-gente className="w-full text-sm">
      <thead>
        <tr className="text-left text-xs uppercase text-gray-400">
          <th data-hoja-col="persona" className="font-medium pb-1">
            Persona
          </th>
          <th data-hoja-col="evento" className="font-medium pb-1 w-16">
            Evento
          </th>
          <th data-no-imprimir className="font-medium pb-1 w-20">
            Tipo
          </th>
          <th
            data-hoja-col="horario"
            className="font-medium pb-1 w-32 text-right"
          >
            Horario
          </th>
          <th data-no-imprimir className="font-medium pb-1 w-16 text-right">
            Horas
          </th>
          {/* En la hoja, la colación en vez de las horas (Felipe,
              29-11-2026: «las horas están de más»). */}
          <th
            data-solo-hoja
            data-hoja-col="colacion"
            className="hidden font-medium pb-1 pr-4 w-24 text-right"
          >
            Colación
          </th>
          {/* Las tareas, en pantalla y en la hoja (doc 10 §21, 05-12-2026). */}
          <th data-hoja-col="tarea" className="font-medium pb-1 pl-3 w-60">
            Tarea AM
          </th>
          <th data-hoja-col="tarea" className="font-medium pb-1 pl-3 w-60">
            Tarea PM
          </th>
          <th data-no-imprimir className="font-medium pb-1 w-28 text-right">
            Estado
          </th>
          <th data-dinero className="font-medium pb-1 w-24 text-right">
            Pago
          </th>
          {/* Una sola casilla angosta: se marca si llegó (Felipe,
              29-11-2026). */}
          <th
            data-solo-hoja
            data-hoja-col="llego"
            className="hidden font-medium pb-1 w-10 text-center"
          >
            Llegó
          </th>
        </tr>
      </thead>
      {grupos.map((g) => {
        const falta = g.necesita !== undefined && g.sentados < g.necesita;
        return (
          <tbody key={g.cargo} data-bloque-hoja>
            <tr data-titulo-hoja>
              <td
                colSpan={EN_PANTALLA}
                data-ancho-completo
                className="pt-3 pb-0.5"
              >
                <div
                  data-franja-cargo
                  className="flex items-center gap-2 rounded bg-gray-50 px-2 py-1"
                >
                  <span className="font-semibold text-gray-900">{g.cargo}</span>
                  <span className="text-xs text-gray-500">
                    <span data-no-imprimir>· </span>
                    {g.personas} {g.personas === 1 ? "persona" : "personas"}
                    <span data-no-imprimir> · {formatoHoras(g.horas)}</span>
                  </span>
                  {g.necesita !== undefined && (
                    <span
                      className={`text-xs ${falta ? "font-medium text-amber-700" : "text-gray-500"}`}
                    >
                      · {g.sentados} de {g.necesita}
                    </span>
                  )}
                  {conSubtotal && g.costo > 0 && (
                    <span
                      data-dinero
                      className="ml-auto text-sm font-semibold tabular-nums text-gray-900"
                    >
                      {pesos(g.costo)}
                    </span>
                  )}
                </div>
              </td>
            </tr>

            {g.gente.map((a) => {
              const pago = pagoDelDia(a);
              const vacia = a.person_id == null;
              return (
                // La fila crece con su tarea más larga y todo va arriba,
                // para leerla en orden (Felipe, 05-12-2026).
                <tr key={a.id} className="border-t border-gray-100 align-top">
                  <td
                    data-hoja-col="persona"
                    className={`py-1 whitespace-nowrap ${vacia ? "text-amber-700" : "text-gray-900"}`}
                  >
                    {vacia ? (
                      "Falta por conseguir"
                    ) : (
                      // Un nombre y un apellido, en la hoja (29-11-2026) y
                      // también en pantalla (05-12-2026): con las tareas al
                      // lado, el nombre no se aprieta. El completo, al pasar.
                      <span title={a.people?.name ?? undefined}>
                        {nombreCorto(a.people?.name ?? "—")}
                      </span>
                    )}
                  </td>
                  <td className="py-1">
                    <EtiquetaDeEvento evento={eventoDe(a.quotation_id)} />
                  </td>
                  {/* Planta o freelance, con los colores de la sábana. */}
                  <td
                    data-no-imprimir
                    className={`py-1 text-xs ${a.kind === "planta" ? "text-blue-700" : "text-violet-700"}`}
                  >
                    {vacia ? "" : a.kind === "planta" ? "planta" : "freelance"}
                  </td>
                  <td
                    data-hoja-col="horario"
                    className="py-1 text-right tabular-nums text-gray-600 whitespace-nowrap"
                  >
                    {a.starts_at && a.ends_at
                      ? `${a.starts_at.slice(0, 5)}–${a.ends_at.slice(0, 5)}`
                      : "—"}
                  </td>
                  <td
                    data-no-imprimir
                    className="py-1 text-right tabular-nums text-gray-600"
                  >
                    {formatoHoras(a.starts_at && a.ends_at ? horasDe(a) : null)}
                  </td>
                  <td
                    data-solo-hoja
                    className="hidden py-1 pr-4 text-right tabular-nums text-gray-600 whitespace-nowrap"
                  >
                    {colacion(a)}
                  </td>
                  {/* Tarea AM y PM: se escriben acá y salen en la hoja;
                      vacías, en blanco para el lápiz (doc 10 §21). */}
                  <CeldasDeTareas personId={a.person_id ?? null} />
                  <td data-no-imprimir className="py-1 text-right">
                    {vacia ? null : a.status === "confirmado" ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700 text-xs">
                        <Check className="w-3.5 h-3.5" /> confirmada
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-amber-700 text-xs">
                        <Search className="w-3.5 h-3.5" /> por confirmar
                      </span>
                    )}
                  </td>
                  {/* La planta, en blanco salvo un adicional; un freelance
                      sin monto, la raya; la silla vacía, su estimado. */}
                  <td
                    data-dinero
                    className={`py-1 text-right tabular-nums ${
                      vacia ? "text-amber-700" : "text-gray-900"
                    }`}
                  >
                    {pago !== null
                      ? pesos(pago)
                      : a.kind === "planta" && !vacia
                        ? ""
                        : "—"}
                  </td>
                  {/* Un cuadrito para marcar con lápiz; la silla vacía no
                      tiene a quién marcar. */}
                  <td
                    data-solo-hoja
                    className="hidden py-1 text-center whitespace-nowrap"
                  >
                    {!vacia && (
                      <span className="inline-block w-3.5 h-3.5 border border-gray-600 align-middle" />
                    )}
                  </td>
                </tr>
              );
            })}

            {/* Un cargo que un evento pide y NO tiene a NADIE también es una
                fila: si no, «Garzón 4 de 4» se lee completo mientras los
                barmans que faltan no aparecen por ninguna parte. */}
            {g.sinNadie.map((q) => (
              <tr
                key={`vacio-${q}`}
                className="border-t border-gray-100 text-amber-700"
              >
                <td className="py-1">nadie puesto todavía</td>
                <td className="py-1">
                  <EtiquetaDeEvento evento={eventoDe(q)} />
                </td>
              </tr>
            ))}
          </tbody>
        );
      })}
    </table>
  );
}
