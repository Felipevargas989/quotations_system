import { Fragment, useState } from "react";
import { Check, ChevronDown, ChevronRight, Search } from "lucide-react";
import Modal from "../../components/Modal";
import type {
  EstadoDelTurno,
  PersonaConTurnos,
} from "../../services/turnos.service";
import { formatFechaEvento } from "../../utils/dates";
import { matchesSearch } from "../../utils/searchMatch";
import BotonesDelLink from "./BotonesDelLink";
import {
  conAlgoPendiente,
  detalleDe,
  ESTADOS,
  estadoDePersona,
  ORDEN,
  resumenDeConfirmaciones,
  type EstadoDePersona,
} from "./confirmaciones";
import { usePrepararSolo } from "./useConfirmaciones";

// LAS CONFIRMACIONES, EN PLANIFICACIÓN (doc 10 §27, 12-12-2026)
//
// Al lado de «Faltan N por conseguir»: cuántas personas están por confirmar
// y cuántas no pueden. Al tocarlo, la lista de esas personas con «Enviar» en
// cada una. Fue una pestaña aparte por un rato: Felipe la sacó, porque lo
// confirmado ya se ve en la sábana.

const PUNTO: Record<EstadoDelTurno, { texto: string; clase: string }> = {
  si: { texto: "Confirmado", clase: "text-emerald-700" },
  no: { texto: "No puede", clase: "text-red-700" },
  pendiente: { texto: "Por responder", clase: "text-amber-700" },
};

const pesos = (n: number | null) =>
  n ? `$${n.toLocaleString("es-CL")}` : "Sin monto";

/** El botón con el resumen; abre la lista. */
export default function ConfirmacionesDePlanificacion({
  personas: todas,
  sinLink,
  preparar,
  periodo,
}: {
  readonly personas: readonly PersonaConTurnos[];
  readonly sinLink: number;
  readonly preparar: () => void;
  /** Los días que se están mirando, ya escritos. */
  readonly periodo: string;
}) {
  const [abierto, setAbierto] = useState(false);
  const personas = todas.filter(conAlgoPendiente);
  // Sin nada pendiente no se muestra; si la ventana está abierta cuando
  // responde el último, no se cierra de golpe.
  if (personas.length === 0 && !abierto) return null;
  const { porConfirmar, noPueden } = resumenDeConfirmaciones(personas);
  const color =
    noPueden > 0
      ? "border-red-200 bg-red-50 text-red-800 hover:bg-red-100"
      : porConfirmar > 0
        ? "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
        : "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100";
  return (
    <>
      <button
        type="button"
        onClick={() => setAbierto(true)}
        className={`flex items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-1.5 text-sm ${color}`}
      >
        {porConfirmar + noPueden === 0 ? (
          <>
            <Check className="h-4 w-4" /> Todos confirmados
          </>
        ) : (
          <span>
            {porConfirmar > 0 && (
              <>
                <strong>{porConfirmar}</strong> por confirmar
              </>
            )}
            {porConfirmar > 0 && noPueden > 0 && " · "}
            {noPueden > 0 && (
              <>
                <strong>{noPueden}</strong> no{" "}
                {noPueden === 1 ? "puede" : "pueden"}
              </>
            )}
          </span>
        )}
        <ChevronRight className="h-4 w-4" />
      </button>
      {abierto && (
        <Modal
          titulo="Confirmaciones"
          subtitulo={periodo}
          ancho="max-w-6xl"
          onCerrar={() => setAbierto(false)}
        >
          <ListaDeConfirmaciones
            personas={personas}
            sinLink={sinLink}
            preparar={preparar}
          />
        </Modal>
      )}
    </>
  );
}

function ListaDeConfirmaciones({
  personas,
  sinLink,
  preparar,
}: {
  readonly personas: readonly PersonaConTurnos[];
  readonly sinLink: number;
  readonly preparar: () => void;
}) {
  usePrepararSolo(sinLink, preparar);
  const [filtro, setFiltro] = useState<EstadoDePersona | null>(null);
  const [busqueda, setBusqueda] = useState("");
  const [abierta, setAbierta] = useState<number | null>(null);

  const cuantas = (e: EstadoDePersona) =>
    personas.filter((p) => estadoDePersona(p) === e).length;
  const visibles = personas
    .filter((p) => !filtro || estadoDePersona(p) === filtro)
    .filter((p) => matchesSearch(busqueda, p.nombre, ...p.cargos))
    .sort(
      (a, b) =>
        ORDEN.indexOf(estadoDePersona(a)) - ORDEN.indexOf(estadoDePersona(b)),
    );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3">
        {ORDEN.filter((e) => cuantas(e) > 0).map((e) => (
          <button
            key={e}
            type="button"
            aria-pressed={filtro === e}
            onClick={() => setFiltro(filtro === e ? null : e)}
            className={`min-w-[9rem] rounded-xl border border-l-4 bg-white px-4 py-2.5 text-left hover:bg-gray-50 ${ESTADOS[e].tarjeta} ${
              filtro === e ? "ring-2 ring-blue-500" : ""
            }`}
          >
            <span className="block text-2xl font-bold tabular-nums">
              {cuantas(e)}
            </span>
            <span className="text-xs text-gray-600">{ESTADOS[e].titulo}</span>
          </button>
        ))}
      </div>

      {/* Los contadores siguen mostrando a todos; la búsqueda acorta la lista. */}
      <div className="relative sm:max-w-sm">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
        <input
          type="search"
          value={busqueda}
          onChange={(ev) => setBusqueda(ev.target.value)}
          placeholder="Buscar por nombre o cargo"
          aria-label="Buscar por nombre o cargo"
          className="w-full rounded-lg border border-gray-300 bg-white py-2 pl-9 pr-3 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
        />
      </div>

      <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
        {/* Anchos fijos: las columnas no se mueven al buscar ni al filtrar. */}
        <table className="w-full min-w-[60rem] table-fixed whitespace-nowrap text-sm">
          <colgroup>
            <col className="w-10" />
            <col className="w-52" />
            <col className="w-44" />
            <col className="w-20" />
            <col className="w-32" />
            <col />
            <col className="w-[13.5rem]" />
          </colgroup>
          <thead>
            <tr className="border-b border-gray-200 bg-gray-50 text-left text-xs uppercase text-gray-500">
              <th />
              <th className="px-3 py-2.5 font-medium">Persona</th>
              <th className="px-3 py-2.5 font-medium">Cargo</th>
              <th className="px-3 py-2.5 text-right font-medium">Turnos</th>
              <th className="px-3 py-2.5 font-medium">Respuesta</th>
              <th className="px-3 py-2.5 font-medium">Detalle</th>
              <th className="right-0 bg-gray-50 px-3 py-2.5 sm:sticky" />
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {personas.length === 0 && (
              <tr>
                <td
                  colSpan={7}
                  className="px-3 py-8 text-center font-medium text-emerald-700"
                >
                  Todos confirmados
                </td>
              </tr>
            )}
            {personas.length > 0 &&
              visibles.length === 0 &&
              busqueda.trim() && (
                <tr>
                  <td
                    colSpan={7}
                    className="px-3 py-8 text-center text-gray-600"
                  >
                    Nadie con ese nombre o cargo
                    {filtro && ` en «${ESTADOS[filtro].titulo}»`}.{" "}
                    <button
                      type="button"
                      onClick={() => setBusqueda("")}
                      className="font-medium text-blue-700 hover:underline"
                    >
                      Limpiar búsqueda
                    </button>
                  </td>
                </tr>
              )}
            {visibles.map((p) => {
              const e = estadoDePersona(p);
              const abre = abierta === p.person_id;
              return (
                <Fragment key={p.person_id}>
                  <tr className="group hover:bg-gray-50">
                    <td className="pl-2">
                      <button
                        type="button"
                        aria-expanded={abre}
                        aria-label={`Ver los turnos de ${p.nombre}`}
                        onClick={() => setAbierta(abre ? null : p.person_id)}
                        className="p-1 text-gray-400 hover:text-gray-700"
                      >
                        {abre ? (
                          <ChevronDown className="h-4 w-4" />
                        ) : (
                          <ChevronRight className="h-4 w-4" />
                        )}
                      </button>
                    </td>
                    <td
                      title={p.nombre}
                      className="truncate px-3 py-2.5 font-medium text-gray-900"
                    >
                      {p.nombre}
                    </td>
                    <td
                      title={p.cargos.join(", ") || undefined}
                      className="truncate px-3 py-2.5 text-gray-600"
                    >
                      {p.cargos.join(", ") || "—"}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-gray-700">
                      {p.turnos.length}
                    </td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${ESTADOS[e].chip}`}
                      >
                        {ESTADOS[e].texto}
                      </span>
                    </td>
                    <td
                      title={detalleDe(p) || undefined}
                      className="truncate px-3 py-2.5 text-xs text-gray-600"
                    >
                      {detalleDe(p)}
                    </td>
                    {/* Fija a la derecha: los botones nunca quedan cortados. */}
                    <td className="right-0 bg-white px-3 py-2 group-hover:bg-gray-50 sm:sticky">
                      <BotonesDelLink p={p} />
                    </td>
                  </tr>
                  {abre &&
                    p.turnos.map((t) => (
                      <tr key={t.id} className="bg-gray-50/70 text-xs">
                        <td />
                        <td className="px-3 py-1.5 text-gray-700">
                          {formatFechaEvento(t.day, "diaYMes")}
                        </td>
                        <td className="px-3 py-1.5 tabular-nums text-gray-600">
                          {t.starts_at && t.ends_at
                            ? `${t.starts_at} a ${t.ends_at}`
                            : "Sin horario"}
                        </td>
                        <td className="px-3 py-1.5 text-right tabular-nums text-gray-700">
                          {pesos(t.amount)}
                        </td>
                        <td
                          className={`px-3 py-1.5 font-medium ${PUNTO[t.estado].clase}`}
                        >
                          {PUNTO[t.estado].texto}
                        </td>
                        <td
                          colSpan={2}
                          title={t.evento ?? undefined}
                          className="truncate px-3 py-1.5 text-gray-600"
                        >
                          {t.evento ?? "Staff"}
                        </td>
                      </tr>
                    ))}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
