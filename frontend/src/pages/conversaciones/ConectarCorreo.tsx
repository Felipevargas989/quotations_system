import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "../../components/toast/Toast";
import {
  conectarBuzon,
  getBuzones,
} from "../../services/conversaciones.service";
import { humanizeApiError } from "../../utils/apiErrors";

/** Conectar un buzón de la casa (doc 28 §78). La llave está en el servidor. */
export default function ConectarCorreo({
  alTerminar,
}: {
  readonly alTerminar: () => void;
}) {
  const qc = useQueryClient();
  const { data: buzones = [] } = useQuery({
    queryKey: ["buzones-para-conectar"],
    queryFn: getBuzones,
  });
  const conectar = useMutation({
    mutationFn: conectarBuzon,
    onSuccess: () =>
      toast.success("Correo conectado. Los chats aparecen en unos minutos."),
    onError: (e) => toast.error(humanizeApiError(e, "No se pudo conectar")),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ["buzones-para-conectar"] });
      alTerminar();
    },
  });
  if (!buzones.length) return null;
  return (
    <div>
      <p className="text-sm font-medium text-gray-900">Conectar un correo</p>
      <p className="text-xs text-gray-500 mt-0.5 mb-2">
        Entran las preguntas de clientes. Los avisos y la publicidad se quedan
        en el buzón.
      </p>
      <ul className="space-y-2">
        {buzones.map((b) => (
          <li
            key={b.direccion}
            className="flex items-center gap-3 rounded-lg border border-gray-200 px-3 py-2"
          >
            <span className="flex-1 min-w-0">
              <span className="block truncate text-sm text-gray-900">
                {b.direccion}
              </span>
              {!b.tiene_llave && (
                <span className="block text-xs text-amber-700">
                  Falta su llave en el servidor
                </span>
              )}
            </span>
            {b.conectado ? (
              <span className="text-xs font-medium text-green-700">
                Conectado
              </span>
            ) : (
              <button
                type="button"
                aria-label={`Conectar ${b.direccion}`}
                disabled={!b.tiene_llave || conectar.isPending}
                onClick={() => conectar.mutate(b.direccion)}
                className="px-3 py-1 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
              >
                Conectar
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
