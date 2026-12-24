import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import ConfirmInline from "../../components/ConfirmInline";
import Modal from "../../components/Modal";
import { toast } from "../../components/toast/Toast";
import {
  descartarPregunta,
  ensenar,
  getLoEnsenado,
  olvidarRegla,
  type LoEnsenado,
} from "../../services/conversaciones.service";
import { humanizeApiError } from "../../utils/apiErrors";
import { diaEnPalabras } from "./conversaciones";

const LLAVE = ["lo-ensenado"];
const VACIA = {
  texto: "",
  id: undefined as string | undefined,
  pregunta: undefined as number | undefined,
};

/** Lo que BelIA sabe para responderles a los clientes, además de lo que ya
 *  trae (doc 28 §43). Vale desde la respuesta siguiente. */
export default function EnsenarABelia({
  onCerrar,
}: {
  readonly onCerrar: () => void;
}) {
  const qc = useQueryClient();
  const caja = useRef<HTMLTextAreaElement>(null);
  const [escrita, setEscrita] = useState(VACIA);
  const [borrando, setBorrando] = useState<string | null>(null);
  const { data, isLoading, isError } = useQuery({
    queryKey: LLAVE,
    queryFn: getLoEnsenado,
  });
  const ponerAlDia = (nuevo: LoEnsenado) => qc.setQueryData(LLAVE, nuevo);
  const falla = (e: unknown) =>
    toast.error(humanizeApiError(e, "No se pudo guardar"));

  const guardar = useMutation({
    mutationFn: () => ensenar({ ...escrita, texto: escrita.texto.trim() }),
    onSuccess: (nuevo) => {
      ponerAlDia(nuevo);
      setEscrita(VACIA);
      toast.success("BelIA lo aprendió");
    },
    onError: falla,
  });
  const olvidar = useMutation({
    mutationFn: olvidarRegla,
    onSuccess: (nuevo, id) => {
      ponerAlDia(nuevo);
      setBorrando(null);
      if (escrita.id === id) setEscrita(VACIA);
    },
    onError: falla,
  });
  const descartar = useMutation({
    mutationFn: descartarPregunta,
    onSuccess: (nuevo, id) => {
      ponerAlDia(nuevo);
      if (escrita.pregunta === id) setEscrita(VACIA);
    },
    onError: falla,
  });
  const escribir = (nueva: Partial<typeof VACIA>) => {
    setEscrita({ ...VACIA, ...nueva });
    caja.current?.focus();
  };
  const pregunta = data?.preguntas.find((p) => p.id === escrita.pregunta);

  return (
    <Modal
      titulo="Enseñar a BelIA"
      subtitulo="Lo que escribas lo usa desde la próxima respuesta a un cliente"
      ancho="max-w-2xl"
      onCerrar={onCerrar}
    >
      <div className="p-5 space-y-5">
        <form
          className="rounded-xl border border-violet-200 bg-violet-50 p-3 space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            guardar.mutate();
          }}
        >
          <label className="block text-sm font-medium text-violet-900">
            {escrita.id
              ? "Cambiar la regla"
              : pregunta
                ? `No supo: ${pregunta.no_supo}`
                : "Nueva regla"}
            <textarea
              ref={caja}
              value={escrita.texto}
              onChange={(e) =>
                setEscrita({ ...escrita, texto: e.target.value })
              }
              rows={3}
              maxLength={500}
              placeholder="Escríbelo como se lo dirías al cliente"
              className="mt-1 block w-full rounded-lg border border-violet-200 bg-white px-3 py-2 text-sm font-normal text-gray-900"
            />
          </label>
          <div className="flex items-center justify-end gap-2">
            <span className="flex-1 text-xs text-violet-900">
              Los precios de cabañas los sigue sacando de Aloha.
            </span>
            {(escrita.id ?? escrita.pregunta) && (
              <button
                type="button"
                onClick={() => setEscrita(VACIA)}
                className="px-3 py-1.5 text-sm rounded-lg border border-gray-200 bg-white text-gray-700 hover:bg-gray-50"
              >
                Cancelar
              </button>
            )}
            <button
              type="submit"
              disabled={escrita.texto.trim().length < 10 || guardar.isPending}
              className="px-4 py-1.5 text-sm font-medium rounded-lg bg-violet-600 text-white hover:bg-violet-700 disabled:opacity-50"
            >
              {guardar.isPending ? "Guardando…" : "Enseñar"}
            </button>
          </div>
        </form>

        {isLoading && <p className="text-sm text-gray-500">Cargando…</p>}
        {isError && (
          <p className="text-sm text-red-700">No se pudo cargar lo enseñado.</p>
        )}
        {data && (
          <>
            {data.preguntas.length > 0 && (
              <section>
                <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-gray-900">
                  Le preguntaron y no supo
                  <span className="rounded-full bg-amber-100 px-1.5 text-xs font-bold text-amber-800">
                    {data.preguntas.length}
                  </span>
                </h3>
                <ul className="divide-y divide-gray-100 rounded-xl border border-amber-200">
                  {data.preguntas.map((p) => (
                    <li
                      key={p.id}
                      className="flex items-start gap-3 px-3 py-2.5 text-sm"
                    >
                      <span className="min-w-0 flex-1 text-gray-900">
                        {p.no_supo}
                        <span className="block text-xs text-gray-500">
                          {p.contacto ?? "Sin nombre"} ·{" "}
                          {diaEnPalabras(p.created_at)}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => escribir({ pregunta: p.id })}
                        className="text-xs font-medium text-violet-700 hover:underline"
                      >
                        Enseñar
                      </button>
                      <button
                        type="button"
                        disabled={descartar.isPending}
                        onClick={() => descartar.mutate(p.id)}
                        className="text-xs text-gray-500 hover:underline disabled:opacity-50"
                      >
                        Descartar
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <section>
              <h3 className="mb-2 text-sm font-semibold text-gray-900">
                Lo que le has enseñado
              </h3>
              <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200">
                {data.reglas.length === 0 && (
                  <li className="px-3 py-3 text-sm text-gray-500">
                    Todavía nada.
                  </li>
                )}
                {data.reglas.map((r) => (
                  <li
                    key={r.id}
                    className="flex items-start gap-3 px-3 py-2.5 text-sm"
                  >
                    <span className="min-w-0 flex-1 whitespace-pre-wrap break-words text-gray-900">
                      {r.texto}
                      <span className="block text-xs text-gray-500">
                        {[r.quien, diaEnPalabras(r.cuando)]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </span>
                    {borrando === r.id ? (
                      <ConfirmInline
                        question="¿Eliminar?"
                        busy={olvidar.isPending}
                        onYes={() => olvidar.mutate(r.id)}
                        onNo={() => setBorrando(null)}
                      />
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => escribir({ id: r.id, texto: r.texto })}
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
                  </li>
                ))}
              </ul>
            </section>
          </>
        )}
      </div>
    </Modal>
  );
}
