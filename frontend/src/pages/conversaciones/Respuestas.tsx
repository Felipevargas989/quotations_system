import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import ConfirmInline from "../../components/ConfirmInline";
import Modal from "../../components/Modal";
import { toast } from "../../components/toast/Toast";
import {
  borrarRespuesta,
  guardarRespuesta,
  type RespuestaGuardada,
} from "../../services/conversaciones.service";
import { humanizeApiError } from "../../utils/apiErrors";

const VACIA = { id: undefined as number | undefined, atajo: "", texto: "" };

/** Los textos que el equipo repite. Son de todos los que atienden. */
export default function Respuestas({
  respuestas,
  onCerrar,
}: {
  readonly respuestas: RespuestaGuardada[];
  readonly onCerrar: () => void;
}) {
  const qc = useQueryClient();
  const [escrita, setEscrita] = useState(VACIA);
  const [borrando, setBorrando] = useState<number | null>(null);
  const ponerAlDia = (lista: RespuestaGuardada[]) =>
    qc.setQueryData(["respuestas-guardadas"], lista);

  const guardar = useMutation({
    mutationFn: () => guardarRespuesta(escrita),
    onSuccess: (lista) => {
      ponerAlDia(lista);
      setEscrita(VACIA);
      toast.success("Respuesta guardada");
    },
    onError: (e) => toast.error(humanizeApiError(e, "No se pudo guardar")),
  });
  const borrar = useMutation({
    mutationFn: borrarRespuesta,
    onSuccess: (lista, id) => {
      ponerAlDia(lista);
      setBorrando(null);
      if (escrita.id === id) setEscrita(VACIA);
    },
    onError: (e) => toast.error(humanizeApiError(e, "No se pudo eliminar")),
  });

  return (
    <Modal
      titulo="Respuestas guardadas"
      subtitulo="En el chat, escribe «/» y elige una"
      ancho="max-w-lg"
      onCerrar={onCerrar}
    >
      <div className="p-5 space-y-5">
        <ul className="divide-y divide-gray-100 border border-gray-200 rounded-xl">
          {respuestas.length === 0 && (
            <li className="px-3 py-3 text-sm text-gray-500">
              Todavía no hay ninguna.
            </li>
          )}
          {respuestas.map((r) => (
            <li key={r.id} className="px-3 py-2.5 text-sm">
              <div className="flex items-center gap-3">
                <span className="font-medium text-gray-900 truncate">
                  /{r.atajo}
                </span>
                <span className="flex-1" />
                {borrando === r.id ? (
                  <ConfirmInline
                    question="¿Eliminar?"
                    busy={borrar.isPending}
                    onYes={() => borrar.mutate(r.id)}
                    onNo={() => setBorrando(null)}
                  />
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => setEscrita(r)}
                      className="text-xs text-blue-700 hover:underline"
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => setBorrando(r.id)}
                      className="text-xs text-red-700 hover:underline"
                    >
                      Eliminar
                    </button>
                  </>
                )}
              </div>
              <p className="mt-0.5 text-xs text-gray-500 line-clamp-2 whitespace-pre-wrap">
                {r.texto}
              </p>
            </li>
          ))}
        </ul>

        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            guardar.mutate();
          }}
        >
          <label className="block text-sm font-medium text-gray-900">
            {escrita.id ? "Cambiar respuesta" : "Nueva respuesta"}
            <input
              value={escrita.atajo}
              onChange={(e) =>
                setEscrita({ ...escrita, atajo: e.target.value })
              }
              maxLength={40}
              placeholder="Nombre corto: cómo llegar"
              aria-label="Nombre corto"
              className="mt-1 w-full px-3 py-1.5 border border-gray-300 rounded-lg text-sm font-normal"
            />
          </label>
          <textarea
            value={escrita.texto}
            onChange={(e) => setEscrita({ ...escrita, texto: e.target.value })}
            maxLength={2000}
            rows={4}
            placeholder="Lo que se le responde al cliente"
            aria-label="Texto de la respuesta"
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
          />
          <div className="flex justify-end gap-2">
            {escrita.id && (
              <button
                type="button"
                onClick={() => setEscrita(VACIA)}
                className="px-3 py-1.5 text-sm rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-50"
              >
                Cancelar
              </button>
            )}
            <button
              type="submit"
              disabled={
                !escrita.atajo.trim() ||
                !escrita.texto.trim() ||
                guardar.isPending
              }
              className="px-4 py-1.5 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {guardar.isPending ? "Guardando…" : "Guardar"}
            </button>
          </div>
        </form>
      </div>
    </Modal>
  );
}
