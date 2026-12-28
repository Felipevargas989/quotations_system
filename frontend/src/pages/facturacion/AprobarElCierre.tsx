import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "../../components/toast/Toast";
import {
  revisarCierre,
  type CierreDeCaja,
  type ResultadoDeLaRevision,
} from "../../services/caja.service";
import { humanizeApiError } from "../../utils/apiErrors";
import { diaYHora } from "./horaDelCierre";
import { Seccion } from "./PiezasDelDocumento";

// CÓMO TERMINA LA REVISIÓN DE UN CIERRE (doc 19 §9.89). «Aprobar» solo si
// cada medio cuadra. Si no, se aprueba con diferencia o queda observada, las
// dos con su motivo. La observada sigue por resolver.

const NOMBRE: Record<string, { texto: string; clase: string }> = {
  aprobada: { texto: "Aprobada", clase: "text-green-700" },
  con_diferencia: {
    texto: "Aprobada con diferencia",
    clase: "text-amber-800",
  },
  observada: { texto: "Observada", clase: "text-violet-700" },
  revisada: { texto: "Revisada", clase: "text-green-700" },
  reabierta: { texto: "Volvió a revisión", clase: "text-blue-700" },
};
const HECHO: Record<ResultadoDeLaRevision, string> = {
  aprobada: "Caja aprobada.",
  con_diferencia: "Caja aprobada con diferencia.",
  observada: "Caja observada.",
};

export default function AprobarElCierre({
  cierre: c,
  onCambio,
}: {
  readonly cierre: CierreDeCaja;
  readonly onCambio: (c: CierreDeCaja) => void;
}) {
  const [nota, setNota] = useState<string | null>(null);
  const [otraVez, setOtraVez] = useState(false);
  const texto = (nota ?? c.nota_revision ?? "").trim();
  const revisar = useMutation({
    mutationFn: (resultado: ResultadoDeLaRevision) =>
      revisarCierre(c.id, resultado, texto || null),
    onSuccess: (nuevo, resultado) => {
      onCambio(nuevo);
      setOtraVez(false);
      toast.success(HECHO[resultado]);
    },
    onError: (e) =>
      toast.error(humanizeApiError(e, "No se pudo guardar la revisión.")),
  });
  // Por medio, no por el total: débito y crédito se pueden compensar.
  const cuadra = c.cuadre.lineas.every((l) => l.diferencia === 0);
  // Doc 26 §7.5: con un pago de Aloha por decidir, solo queda observarla.
  const falta = (c.por_decidir ?? []).length > 0;
  const decidido = c.estado === "revisada" && !otraVez;
  // Un cierre revisado antes del §9.89 no trae su historial.
  const historial = c.revisiones?.length
    ? c.revisiones
    : c.revisado_en
      ? [
          {
            resultado: "revisada",
            nota: c.nota_revision,
            por: c.revisado_por_nombre,
            en: c.revisado_en,
          },
        ]
      : [];

  return (
    <Seccion titulo="Decisión">
      {historial.length > 0 && (
        <ul className="space-y-0.5 text-xs text-gray-600">
          {historial.map((r) => (
            <li key={r.en}>
              <span className={`font-semibold ${NOMBRE[r.resultado].clase}`}>
                {NOMBRE[r.resultado].texto}
              </span>{" "}
              · {r.por ?? "—"}, {diaYHora(r.en)}
              {r.nota ? `: ${r.nota}` : ""}
            </li>
          ))}
        </ul>
      )}
      {decidido ? (
        <button
          type="button"
          onClick={() => setOtraVez(true)}
          className="text-sm font-semibold text-blue-700 hover:underline"
        >
          Cambiar la decisión
        </button>
      ) : (
        <>
          <label className="block">
            <span className="text-xs text-gray-500">
              {cuadra
                ? "Nota de la revisión"
                : "Para cerrar con diferencia, explica qué pasó"}
            </span>
            <input
              value={nota ?? c.nota_revision ?? ""}
              maxLength={500}
              placeholder={
                cuadra ? "Opcional" : "Qué se revisó y qué falta explicar"
              }
              onChange={(e) => setNota(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-transparent focus:ring-2 focus:ring-blue-500"
            />
          </label>
          <div className="flex flex-wrap items-center gap-2">
            {falta ? (
              <span className="text-sm text-amber-800">
                Primero decide los pagos de Aloha, arriba.
              </span>
            ) : cuadra ? (
              <button
                type="button"
                disabled={revisar.isPending}
                onClick={() => revisar.mutate("aprobada")}
                className="rounded-lg bg-green-600 px-3 py-2 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-50"
              >
                Aprobar
              </button>
            ) : (
              <button
                type="button"
                disabled={revisar.isPending || !texto}
                onClick={() => revisar.mutate("con_diferencia")}
                className="rounded-lg bg-amber-500 px-3 py-2 text-sm font-semibold text-white hover:bg-amber-600 disabled:opacity-50"
              >
                Aprobar con diferencia
              </button>
            )}
            <button
              type="button"
              disabled={revisar.isPending || !texto}
              onClick={() => revisar.mutate("observada")}
              className="rounded-lg border border-violet-200 bg-violet-50 px-3 py-2 text-sm font-semibold text-violet-700 hover:bg-violet-100 disabled:opacity-50"
            >
              Dejar observada
            </button>
            {!texto && (
              <span className="text-xs text-gray-500">
                {cuadra
                  ? "Para dejarla observada, escribe el motivo."
                  : "Escribe el motivo para decidir."}
              </span>
            )}
          </div>
        </>
      )}
    </Seccion>
  );
}
