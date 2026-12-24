import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { FileText } from "lucide-react";
import ConfirmInline from "../../components/ConfirmInline";
import { toast } from "../../components/toast/Toast";
import { reabrirNomina } from "../../services/people.service";
import type { Nomina } from "../../types/people.types";
import { humanizeApiError } from "../../utils/apiErrors";
import { formatMomento } from "../../utils/dates";

// REABRIR UNA NÓMINA QUE NO SE CARGÓ AL BANCO (doc 10 §29, 23-12-2026).

const clp = (n: number) => "$" + Math.round(n || 0).toLocaleString("es-CL");
const gente = (n: number) => `${String(n)} ${n === 1 ? "persona" : "personas"}`;

/** «Reabrir», en la nómina abierta: solo si nadie está pagado ni
 *  seleccionado en el banco (el motor lo vuelve a revisar). */
export function BotonReabrirNomina({
  id,
  personas,
  total,
  onReabierta,
}: {
  readonly id: number;
  readonly personas: number;
  readonly total: number;
  readonly onReabierta: () => void;
}) {
  const [preguntando, setPreguntando] = useState(false);
  const qc = useQueryClient();
  const reabrir = useMutation({
    mutationFn: () => reabrirNomina(id),
    onSuccess: async () => {
      toast.success("Nómina reabierta: volvió a Liquidaciones por pagar.");
      onReabierta();
      await qc.invalidateQueries({ queryKey: ["people"] });
    },
    onError: (e: unknown) => {
      setPreguntando(false);
      toast.error(humanizeApiError(e));
    },
  });

  if (!preguntando)
    return (
      <button
        type="button"
        onClick={() => setPreguntando(true)}
        title="Si no la cargaste al banco, vuelve a Liquidaciones por pagar"
        className="whitespace-nowrap px-4 py-2 border border-gray-300 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-50"
      >
        Reabrir
      </button>
    );
  return (
    <div className="flex flex-col items-end gap-1 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2">
      <p className="text-xs text-amber-800">
        Vuelven a por pagar {gente(personas)} · {clp(total)}. Si ya la cargaste
        al banco, se pagaría dos veces.
      </p>
      <ConfirmInline
        question="¿Seguro que no la cargaste al banco?"
        yesLabel="No la cargué, reabrir"
        busy={reabrir.isPending}
        onYes={() => reabrir.mutate()}
        onNo={() => setPreguntando(false)}
      />
    </div>
  );
}

/** La reabierta, en la lista: queda como registro y no se abre. */
export function FilaReabierta({ n }: { readonly n: Nomina }) {
  return (
    <div className="w-full flex items-center gap-3 px-4 py-3">
      <FileText className="w-4 h-4 text-gray-300" />
      <span className="flex-1 min-w-0">
        <span className="block truncate font-medium text-gray-500">
          {n.label}
        </span>
        <span className="block text-xs text-gray-500">
          La reabrió {n.reabierta_por ?? "alguien"} ·{" "}
          {formatMomento(n.reabierta_at, "diaHora")} ·{" "}
          {gente(n.reabierta_personas ?? 0)}
        </span>
      </span>
      <span className="w-28 text-right tabular-nums text-gray-400 line-through shrink-0">
        {clp(n.reabierta_total ?? 0)}
      </span>
      <span className="w-24 text-center text-xs px-2 py-0.5 rounded-full border whitespace-nowrap shrink-0 bg-amber-50 text-amber-700 border-amber-200">
        Reabierta
      </span>
    </div>
  );
}
