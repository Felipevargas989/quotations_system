import { Fragment, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ChevronRight, Copy, Link2 } from "lucide-react";
import IconoWhatsApp from "../../components/IconoWhatsApp";
import PageSkeleton from "../../components/PageSkeleton";
import { toast } from "../../components/toast/Toast";
import {
  getConfirmaciones,
  marcarEnviado,
  prepararEnlaces,
  type EstadoDelTurno,
  type PersonaConTurnos,
} from "../../services/turnos.service";
import { humanizeApiError } from "../../utils/apiErrors";
import {
  formatFechaEvento,
  hoyEnChile,
  hoyEnChileMas,
} from "../../utils/dates";
import {
  detalleDe,
  ESTADOS,
  estadoDePersona,
  ORDEN,
  type EstadoDePersona,
} from "./confirmaciones";

// CONFIRMACIONES (doc 10 §27, 12-12-2026)
//
// Cada freelance con turnos en esos días, en qué está y el botón que abre
// WhatsApp con el mensaje escrito. Eventia no envía nada sola: lo manda la
// persona que aprieta el botón, desde su propio WhatsApp.

const casilla =
  "rounded-lg border border-gray-300 px-3 py-1.5 text-sm focus:border-transparent focus:ring-2 focus:ring-blue-500";

const PUNTO: Record<EstadoDelTurno, { texto: string; clase: string }> = {
  si: { texto: "Confirmado", clase: "text-emerald-700" },
  no: { texto: "No puede", clase: "text-red-700" },
  pendiente: { texto: "Por responder", clase: "text-amber-700" },
};

const pesos = (n: number | null) =>
  n ? `$${n.toLocaleString("es-CL")}` : "Sin monto";

export default function ConfirmacionesTab() {
  const qc = useQueryClient();
  // Las mismas dos semanas con que abre la planificación.
  const [desde, setDesde] = useState(hoyEnChile);
  const [hasta, setHasta] = useState(() => hoyEnChileMas(13));
  const [filtro, setFiltro] = useState<EstadoDePersona | null>(null);
  const [abierta, setAbierta] = useState<number | null>(null);

  const clave = ["people", "confirmaciones", desde, hasta];
  const { data, isLoading, error } = useQuery({
    queryKey: clave,
    queryFn: () => getConfirmaciones(desde, hasta),
    enabled: !!desde && !!hasta,
    // Las respuestas llegan de afuera: se vuelve a mirar cada minuto.
    refetchInterval: 60_000,
  });

  const preparar = useMutation({
    mutationFn: () => prepararEnlaces(desde, hasta),
    onSuccess: (r) => {
      qc.setQueryData(clave, r);
      toast.success("Links listos. Ahora envíalos por WhatsApp.");
    },
    onError: (e: unknown) => toast.error(humanizeApiError(e)),
  });

  const enviado = useMutation({
    mutationFn: marcarEnviado,
    onSuccess: () => qc.invalidateQueries({ queryKey: clave }),
  });

  const copiar = async (p: PersonaConTurnos) => {
    if (!p.enlace) return;
    try {
      await navigator.clipboard.writeText(p.enlace.url);
      toast.success(`Link de ${p.nombre} copiado.`);
      enviado.mutate(p.person_id);
    } catch {
      toast.error("No se pudo copiar el link.");
    }
  };

  const personas = data?.personas ?? [];
  const cuantas = (e: EstadoDePersona) =>
    personas.filter((p) => estadoDePersona(p) === e).length;
  const visibles = personas
    .filter((p) => !filtro || estadoDePersona(p) === filtro)
    .sort(
      (a, b) =>
        ORDEN.indexOf(estadoDePersona(a)) - ORDEN.indexOf(estadoDePersona(b)),
    );
  const sinLink = personas.filter((p) => !p.enlace && !p.bloqueada).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 text-sm text-gray-500">
          Turnos del
          <input
            type="date"
            aria-label="Desde"
            value={desde}
            onChange={(e) => setDesde(e.target.value)}
            className={casilla}
          />
          al
          <input
            type="date"
            aria-label="Hasta"
            value={hasta}
            onChange={(e) => setHasta(e.target.value)}
            className={casilla}
          />
        </div>
        {sinLink > 0 && (
          <button
            type="button"
            onClick={() => preparar.mutate()}
            disabled={preparar.isPending}
            className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >
            <Link2 className="h-4 w-4" />
            {preparar.isPending
              ? "Preparando…"
              : sinLink === 1
                ? "Preparar 1 link"
                : `Preparar ${sinLink} links`}
          </button>
        )}
      </div>

      {isLoading ? (
        <PageSkeleton />
      ) : error ? (
        <p className="py-12 text-center text-red-700">
          {humanizeApiError(error)}
        </p>
      ) : personas.length === 0 ? (
        <p className="py-12 text-center text-gray-500">
          No hay freelance con turnos en esos días.
        </p>
      ) : (
        <>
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
                <span className="text-xs text-gray-600">
                  {ESTADOS[e].titulo}
                </span>
              </button>
            ))}
          </div>

          <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
            <table className="w-full whitespace-nowrap text-sm">
              <thead>
                <tr className="border-b border-gray-200 bg-gray-50 text-left text-xs uppercase text-gray-500">
                  <th className="w-8" />
                  <th className="px-3 py-2.5 font-medium">Persona</th>
                  <th className="px-3 py-2.5 font-medium">Cargo</th>
                  <th className="px-3 py-2.5 text-right font-medium">Turnos</th>
                  <th className="px-3 py-2.5 font-medium">Respuesta</th>
                  <th className="px-3 py-2.5 font-medium">Detalle</th>
                  <th className="px-3 py-2.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {visibles.map((p) => {
                  const e = estadoDePersona(p);
                  const abre = abierta === p.person_id;
                  const faltan = p.turnos.some((t) => t.estado === "pendiente");
                  return (
                    <Fragment key={p.person_id}>
                      <tr className="hover:bg-gray-50">
                        <td className="pl-2">
                          <button
                            type="button"
                            aria-expanded={abre}
                            aria-label={`Ver los turnos de ${p.nombre}`}
                            onClick={() =>
                              setAbierta(abre ? null : p.person_id)
                            }
                            className="p-1 text-gray-400 hover:text-gray-700"
                          >
                            {abre ? (
                              <ChevronDown className="h-4 w-4" />
                            ) : (
                              <ChevronRight className="h-4 w-4" />
                            )}
                          </button>
                        </td>
                        <td className="px-3 py-2.5 font-medium text-gray-900">
                          {p.nombre}
                        </td>
                        <td className="px-3 py-2.5 text-gray-600">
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
                        <td className="px-3 py-2.5 text-xs text-gray-600">
                          {detalleDe(p)}
                        </td>
                        <td className="px-3 py-2">
                          {p.enlace && (
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => void copiar(p)}
                                aria-label={`Copiar el link de ${p.nombre}`}
                                title="Copiar el link"
                                className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-800"
                              >
                                <Copy className="h-4 w-4" />
                              </button>
                              {p.enlace.whatsapp && faltan && (
                                <a
                                  href={p.enlace.whatsapp}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={() => enviado.mutate(p.person_id)}
                                  className="flex items-center gap-1.5 rounded-lg bg-[#25D366] px-3 py-1.5 text-xs font-semibold text-white hover:brightness-95"
                                >
                                  <IconoWhatsApp size={14} />
                                  {p.enlace.enviado_en ? "Recordar" : "Enviar"}
                                </a>
                              )}
                            </div>
                          )}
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
                              className="px-3 py-1.5 text-gray-600"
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
        </>
      )}
    </div>
  );
}
