import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import ConfirmInline from "../../components/ConfirmInline";
import { toast } from "../../components/toast/Toast";
import {
  conectarBuzon,
  desconectarBuzon,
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
  const alGuardar = () => {
    void qc.invalidateQueries({ queryKey: ["buzones-para-conectar"] });
    alTerminar();
  };
  const conectar = useMutation({
    mutationFn: conectarBuzon,
    onSuccess: () =>
      toast.success("Correo conectado. Los chats aparecen en unos minutos."),
    onError: (e) => toast.error(humanizeApiError(e, "No se pudo conectar")),
    onSettled: alGuardar,
  });
  const [cortando, setCortando] = useState<string | null>(null);
  const desconectar = useMutation({
    mutationFn: desconectarBuzon,
    onSuccess: () => toast.success("Correo desconectado."),
    onError: (e) => toast.error(humanizeApiError(e, "No se pudo desconectar")),
    onSettled: () => {
      setCortando(null);
      alGuardar();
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
              {b.personal && (
                <span className="block text-xs text-gray-500">
                  {b.solo_lo_ve
                    ? `Solo lo ve ${b.solo_lo_ve}`
                    : "Nadie entra a Eventia con ese correo"}
                </span>
              )}
              {!b.tiene_llave && (
                <span className="block text-xs text-amber-700">
                  Falta su llave en el servidor
                </span>
              )}
            </span>
            {b.conectado ? (
              <span className="flex items-center gap-3 text-xs">
                <span className="font-medium text-green-700">Conectado</span>
                {/* Los demás se desconectan en su canal. */}
                {b.personal &&
                  (cortando === b.direccion ? (
                    <ConfirmInline
                      question="¿Desconectar?"
                      yesLabel="Sí, desconectar"
                      busy={desconectar.isPending}
                      onYes={() => desconectar.mutate(b.direccion)}
                      onNo={() => setCortando(null)}
                    />
                  ) : (
                    <button
                      type="button"
                      aria-label={`Desconectar ${b.direccion}`}
                      onClick={() => setCortando(b.direccion)}
                      className="text-gray-500 hover:text-red-700"
                    >
                      Desconectar
                    </button>
                  ))}
              </span>
            ) : (
              <button
                type="button"
                aria-label={`Conectar ${b.direccion}`}
                disabled={
                  !b.tiene_llave ||
                  conectar.isPending ||
                  (b.personal && !b.solo_lo_ve)
                }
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
