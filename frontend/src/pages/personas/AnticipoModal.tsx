import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Modal from "../../components/Modal";
import HoraInput from "../../components/inputs/HoraInput";
import NumberInput from "../../components/inputs/NumberInput";
import { toast } from "../../components/toast/Toast";
import {
  crearAnticipo,
  previaAnticipo,
  updateStaff,
} from "../../services/people.service";
import type { Asignacion, Persona } from "../../types/people.types";
import { humanizeApiError } from "../../utils/apiErrors";
import CuerpoDeRevision from "./RevisionDeNomina";

// EL ANTICIPO ES UNA NÓMINA DE UNA PERSONA (doc 10 §18, 30-11-2026).
//
// Felipe: «Camila entra, dice pagar anticipo, selecciona los días, pone
// pagar y hace el mismo proceso que hace cuando carga la nómina. Muestra
// los datos de la cuenta corriente… deja modificar la hora, deja
// modificar los montos… Selecciona generar nómina y a mí me parece que
// hay una nómina generada solo de esa persona».
//
// Dos pasos: elegir los días (solo los ya trabajados, solo la jornada) y
// la misma revisión de la nómina (CuerpoDeRevision), con las horas y el
// monto de cada día a mano. «Generar nómina» la deja en Nómina, y ahí se
// paga como cualquier otra.

const clp = (n: number) => "$" + Math.round(n || 0).toLocaleString("es-CL");
const iso = (v: string | null | undefined) => (v ? String(v).slice(0, 10) : "");
const rotuloDia = (d: string) =>
  new Date(`${d}T12:00:00Z`).toLocaleDateString("es-CL", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
const dondeDe = (a: Asignacion) =>
  a.quotations
    ? `#${String(a.quotations.quotation_number)}${
        a.quotations.clients?.name ? ` · ${a.quotations.clients.name}` : ""
      }`
    : "Staff";

export default function AnticipoModal({
  persona,
  jornadas,
  onCerrar,
}: {
  readonly persona: Persona;
  /** Las jornadas que se pueden anticipar: suyas, con monto, sin nómina
   *  y ya trabajadas (hoy incluido). */
  readonly jornadas: readonly Asignacion[];
  readonly onCerrar: () => void;
}) {
  const qc = useQueryClient();
  const [paso, setPaso] = useState<"dias" | "revision">("dias");
  const [elegidas, setElegidas] = useState<ReadonlySet<number>>(new Set());
  const ids = [...elegidas].sort((a, b) => a - b);
  const lasElegidas = jornadas.filter((a) => elegidas.has(a.id));
  const suma = lasElegidas.reduce((t, a) => t + Number(a.amount ?? 0), 0);

  const refrescarHistorial = () =>
    qc.invalidateQueries({ queryKey: ["people", "historial", persona.id] });

  const {
    data: previa,
    isLoading,
    error,
  } = useQuery({
    queryKey: ["people", "anticipo-previa", persona.id, ids],
    queryFn: () => previaAnticipo({ person_id: persona.id, staff_ids: ids }),
    enabled: paso === "revision" && ids.length > 0,
    staleTime: 0,
  });

  const cambiar = useMutation({
    mutationFn: (v: {
      id: number;
      cambios: Parameters<typeof updateStaff>[1];
    }) => updateStaff(v.id, v.cambios),
    onSuccess: async () => {
      await refrescarHistorial();
      await qc.invalidateQueries({
        queryKey: ["people", "anticipo-previa", persona.id],
      });
    },
    onError: (e: unknown) => toast.error(humanizeApiError(e)),
  });

  const generar = useMutation({
    mutationFn: () => crearAnticipo({ person_id: persona.id, staff_ids: ids }),
    onSuccess: async () => {
      toast.success(
        `Anticipo de ${persona.name} generado: queda en Nómina para pagarlo`,
      );
      await Promise.all([
        refrescarHistorial(),
        qc.invalidateQueries({ queryKey: ["people", "payrolls"] }),
      ]);
      onCerrar();
    },
    onError: (e: unknown) => toast.error(humanizeApiError(e)),
  });

  const alternar = (id: number) =>
    setElegidas((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  if (paso === "dias") {
    return (
      <Modal
        titulo={`Anticipo · ${persona.name}`}
        subtitulo="Días trabajados que aún no entran a una nómina. Solo la jornada: la propina sigue su reparto."
        ancho="max-w-xl"
        onCerrar={onCerrar}
        pie={
          <>
            <span className="mr-auto text-sm text-gray-600">
              {elegidas.size === 0
                ? "Elige los días"
                : `${String(elegidas.size)} ${elegidas.size === 1 ? "día" : "días"} · ${clp(suma)}`}
            </span>
            <button
              type="button"
              onClick={() => setPaso("revision")}
              disabled={elegidas.size === 0}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-40"
            >
              Revisar →
            </button>
          </>
        }
      >
        {jornadas.length === 0 ? (
          <p className="text-sm text-gray-500">
            No tiene días trabajados sin pagar.
          </p>
        ) : (
          <ul className="space-y-1.5">
            {jornadas.map((a) => {
              const marcada = elegidas.has(a.id);
              return (
                <li key={a.id}>
                  <label
                    className={`flex items-center gap-3 rounded-lg border px-3 py-2 text-sm cursor-pointer ${
                      marcada
                        ? "border-blue-300 bg-blue-50 text-blue-900"
                        : "border-gray-200 hover:bg-gray-50"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={marcada}
                      onChange={() => alternar(a.id)}
                    />
                    <span className="flex-1">
                      {rotuloDia(iso(a.day))} · {dondeDe(a)}
                    </span>
                    <span className="tabular-nums">{clp(Number(a.amount ?? 0))}</span>
                  </label>
                </li>
              );
            })}
          </ul>
        )}
      </Modal>
    );
  }

  return (
    <Modal
      titulo="Revisa antes de subir al banco"
      subtitulo={`Anticipo · ${persona.name}${previa ? ` · ${clp(previa.total)}` : ""}`}
      ancho="max-w-5xl"
      onCerrar={onCerrar}
      pie={
        <>
          <button
            type="button"
            onClick={() => setPaso("dias")}
            className="mr-auto px-3 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-lg"
          >
            ← Volver a los días
          </button>
          <button
            type="button"
            onClick={() => generar.mutate()}
            disabled={isLoading || !previa || generar.isPending || cambiar.isPending}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-40 whitespace-nowrap"
          >
            {generar.isPending ? "Generando…" : "Generar nómina"}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        {/* Las horas y el monto de cada día, a mano: es lo mismo que se
            corrige en Liquidación, en la misma fila. */}
        <ul className="space-y-1.5">
          {lasElegidas.map((a) => (
            <li
              key={a.id}
              className="flex flex-wrap items-center gap-3 rounded-lg border border-gray-200 px-3 py-2 text-sm"
            >
              <span className="flex-1 min-w-[12rem]">
                {rotuloDia(iso(a.day))} · {dondeDe(a)}
              </span>
              <span className="flex items-center gap-1.5 text-xs text-gray-600">
                <HoraInput
                  value={a.starts_at}
                  onChange={(v) => cambiar.mutate({ id: a.id, cambios: { starts_at: v } })}
                  compacta
                  aria-label={`Entrada del ${iso(a.day)}`}
                />
                <span className="text-gray-400">a</span>
                <HoraInput
                  value={a.ends_at}
                  onChange={(v) => cambiar.mutate({ id: a.id, cambios: { ends_at: v } })}
                  compacta
                  aria-label={`Salida del ${iso(a.day)}`}
                />
              </span>
              <div className="w-28 relative">
                <span className="absolute left-2 top-1/2 -translate-y-1/2 text-sm text-gray-400 pointer-events-none">
                  $
                </span>
                <NumberInput
                  value={a.amount ?? undefined}
                  onCommit={(v: number | undefined) => {
                    if (v && v > 0 && v !== Number(a.amount ?? 0))
                      cambiar.mutate({ id: a.id, cambios: { amount: v } });
                  }}
                  aria-label={`Monto del ${iso(a.day)}`}
                  className="w-full border border-gray-300 rounded-lg pl-5 pr-2 py-1 text-sm text-right"
                />
              </div>
            </li>
          ))}
        </ul>
        <CuerpoDeRevision previa={previa} isLoading={isLoading} error={error} />
      </div>
    </Modal>
  );
}
