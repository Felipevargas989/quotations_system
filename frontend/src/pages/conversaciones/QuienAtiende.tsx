import { useMutation } from "@tanstack/react-query";
import { Sparkles, UserRound } from "lucide-react";
import { toast } from "../../components/toast/Toast";
import { quienAtiende } from "../../services/conversaciones.service";
import { humanizeApiError } from "../../utils/apiErrors";

/** Quién contesta este chat, y el botón para cambiarlo (doc 28 §31). */
export default function QuienAtiende({
  chat,
  belia,
  sePuedeDejar,
  onCambio,
}: {
  readonly chat: number;
  readonly belia: boolean;
  readonly sePuedeDejar: boolean;
  readonly onCambio: () => unknown;
}) {
  const cambiar = useMutation({
    mutationFn: (quien: "belia" | "persona") => quienAtiende(chat, quien),
    onError: (e) => toast.error(humanizeApiError(e, "No se pudo cambiar")),
    onSettled: onCambio,
  });
  if (!belia && !sePuedeDejar) return null;
  const Icono = belia ? Sparkles : UserRound;
  return (
    <div
      className={`flex items-center gap-2 px-4 py-1.5 text-sm border-b border-gray-200 ${
        belia ? "bg-violet-50 text-violet-900" : "bg-white text-gray-600"
      }`}
    >
      <Icono className="w-4 h-4 shrink-0" />
      <span role="status">
        {belia ? "Responde BelIA" : "Responde el equipo"}
      </span>
      <span className="flex-1" />
      <button
        type="button"
        disabled={cambiar.isPending}
        onClick={() => cambiar.mutate(belia ? "persona" : "belia")}
        className={`px-3 py-1 text-xs font-medium rounded-lg border whitespace-nowrap disabled:opacity-50 ${
          belia
            ? "border-violet-300 bg-white text-violet-800 hover:bg-violet-100"
            : "border-gray-200 text-violet-700 hover:bg-violet-50"
        }`}
      >
        {belia ? "Lo tomo yo" : "Que siga BelIA"}
      </button>
    </div>
  );
}
