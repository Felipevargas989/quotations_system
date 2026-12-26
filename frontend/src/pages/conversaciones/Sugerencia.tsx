import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Pencil, Send, Sparkles, X } from "lucide-react";
import { toast } from "../../components/toast/Toast";
import {
  descartarSugerencia,
  getSugerencia,
  responderConDato,
  type SugerenciaDeBelia,
} from "../../services/conversaciones.service";
import { useAuth } from "../../contexts/AuthContext";
import { humanizeApiError } from "../../utils/apiErrors";
import PdfAdjunto from "./PdfAdjunto";

/** Lo que BelIA respondería (doc 28 §18). Nada sale sin un clic de aquí. */
export default function Sugerencia({
  chat,
  ultimoMensaje,
  reserva,
  onEnviar,
  onCorregir,
}: {
  readonly chat: number;
  /** El último mensaje del cliente: si escribe otro, se piensa de nuevo. */
  readonly ultimoMensaje: number;
  /** En qué va su reserva: si cambia, se pide de nuevo. */
  readonly reserva: string;
  readonly onEnviar: (s: SugerenciaDeBelia) => void;
  readonly onCorregir: (s: SugerenciaDeBelia) => void;
}) {
  const qc = useQueryClient();
  const llave = ["sugerencia", chat, ultimoMensaje, reserva];
  const { data, isFetching, isError, refetch } = useQuery({
    queryKey: llave,
    queryFn: () => getSugerencia(chat),
    // Mientras el cliente sigue escribiendo, el motor pide esperar.
    refetchInterval: (q) => (q.state.data?.estado === "espera" ? 4000 : false),
    refetchOnWindowFocus: false,
    staleTime: Infinity,
    retry: false,
  });
  const ensena = useAuth().permisos.includes("belia_ensenar");
  // `null`: la caja está cerrada.
  const [dato, setDato] = useState<string | null>(null);
  const falta = (dato ?? "").trim().length < 10;
  const conDato = useMutation({
    mutationFn: ({ s, guardar }: { s: number; guardar: boolean }) =>
      responderConDato(chat, s, { texto: (dato ?? "").trim(), guardar }),
    onSuccess: (nueva, { guardar }) => {
      setDato(null);
      qc.setQueryData(llave, nueva);
      if (guardar) {
        toast.success("Bela lo aprendió");
        void qc.invalidateQueries({ queryKey: ["lo-ensenado"] });
      }
    },
    onError: (e) => {
      toast.error(humanizeApiError(e, "No se pudo"));
      void refetch();
    },
  });
  const descartar = useMutation({
    mutationFn: (id: number) => descartarSugerencia(chat, id),
    onSuccess: () => qc.setQueryData(llave, { estado: "nada" }),
    onError: (e) => toast.error(humanizeApiError(e, "No se pudo descartar")),
  });

  if (data?.estado === "espera" || (isFetching && !data))
    return (
      <p role="status" className="px-4 py-2 text-xs text-violet-800">
        Bela está preparando una respuesta…
      </p>
    );
  if (isError || data?.estado === "no_pudo")
    return (
      <p role="status" className="px-4 py-2 text-xs text-gray-500">
        Bela no pudo sugerir una respuesta.{" "}
        <button
          type="button"
          disabled={isFetching}
          onClick={() => void refetch()}
          className="text-blue-700 hover:underline disabled:opacity-50"
        >
          Intentar de nuevo
        </button>
      </p>
    );
  if (data?.estado === "sin_cupo")
    return (
      <p role="status" className="px-4 py-2 text-xs text-amber-700">
        Bela llegó a su cupo de este mes para responder clientes.
      </p>
    );
  if (data?.estado !== "lista") return null;

  const s = data.sugerencia;
  const ocupada = descartar.isPending || conDato.isPending;
  return (
    <section
      aria-label="Respuesta sugerida por Bela"
      className="mx-3 mt-3 rounded-lg border border-violet-200 bg-violet-50 px-3 py-2 text-sm"
    >
      <div className="flex items-center gap-1.5 text-xs font-medium text-violet-800">
        <Sparkles className="w-3.5 h-3.5 shrink-0" />
        Bela sugiere
        {s.accion === "pasar" && (
          <span className="px-2 py-0.5 rounded-full border border-amber-200 bg-amber-50 text-amber-800 whitespace-nowrap">
            Para una persona
          </span>
        )}
        <span className="flex-1" />
        <button
          type="button"
          disabled={ocupada}
          onClick={() => descartar.mutate(s.id)}
          aria-label="Descartar la sugerencia"
          className="p-1 rounded text-violet-700 hover:bg-violet-100 disabled:opacity-50"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="max-h-48 overflow-y-auto">
        <p className="mt-1 whitespace-pre-wrap break-words text-gray-900">
          {s.texto}
        </p>
        {s.respuesta?.pdf && (
          <div className="mt-2">
            <PdfAdjunto pdf={s.respuesta.pdf} />
          </div>
        )}
        {s.nota && (
          <p className="mt-2 whitespace-pre-wrap break-words text-xs text-amber-900">
            <span className="font-medium">Nota interna:</span> {s.nota}
          </p>
        )}
        {s.no_supo && (
          <p className="mt-1 text-xs text-gray-600">
            <span className="font-medium">No lo sabía:</span> {s.no_supo}
            {ensena && dato === null && (
              <button
                type="button"
                disabled={ocupada}
                onClick={() => setDato("")}
                className="ml-2 font-medium text-violet-700 hover:underline disabled:opacity-50"
              >
                {s.no_supo_visto_en ? "Darle el dato" : "Enseñarle"}
              </button>
            )}
          </p>
        )}
        {s.no_supo && ensena && dato !== null && (
          <form
            className="mt-2 rounded-lg border border-violet-200 bg-white p-2"
            onSubmit={(e) => {
              e.preventDefault();
              conDato.mutate({ s: s.id, guardar: !s.no_supo_visto_en });
            }}
          >
            <textarea
              autoFocus
              value={dato}
              onChange={(e) => setDato(e.target.value)}
              rows={2}
              maxLength={500}
              disabled={ocupada}
              aria-label="La respuesta que no sabía"
              placeholder="Dile la respuesta y la escribe de nuevo"
              className="block w-full resize-none rounded border border-gray-300 px-2 py-1 text-sm"
            />
            <div className="mt-1.5 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                disabled={ocupada || falta}
                onClick={() => conDato.mutate({ s: s.id, guardar: false })}
                className="whitespace-nowrap rounded-lg border border-gray-200 px-3 py-1 text-xs text-gray-700 hover:bg-gray-50 disabled:opacity-50"
              >
                Solo esta vez
              </button>
              {!s.no_supo_visto_en && (
                <button
                  type="submit"
                  disabled={ocupada || falta}
                  className="whitespace-nowrap rounded-lg bg-violet-600 px-3 py-1 text-xs font-medium text-white hover:bg-violet-700 disabled:opacity-50"
                >
                  {conDato.isPending ? "Escribiendo…" : "Enseñar"}
                </button>
              )}
            </div>
          </form>
        )}
        {s.avisos.map((a) => (
          <p
            key={a}
            className="mt-1 flex items-start gap-1 text-xs text-amber-800"
          >
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-px" />
            {a}
          </p>
        ))}
      </div>
      <div className="mt-2 flex items-center gap-2">
        {/* Con un precio o un enlace por revisar, hay que pasar por la caja. */}
        {s.avisos.length === 0 && (
          <button
            type="button"
            disabled={ocupada}
            onClick={() => onEnviar(s)}
            className="flex shrink-0 items-center gap-1.5 whitespace-nowrap px-3 py-1.5 text-sm font-medium rounded-lg bg-violet-600 text-white hover:bg-violet-700 disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            Enviar así
          </button>
        )}
        <button
          type="button"
          disabled={ocupada}
          onClick={() => onCorregir(s)}
          className="flex shrink-0 items-center gap-1.5 whitespace-nowrap px-3 py-1.5 text-sm rounded-lg border border-violet-200 bg-white text-violet-800 hover:bg-violet-100 disabled:opacity-50"
        >
          <Pencil className="w-3.5 h-3.5" />
          Corregir
        </button>
        {s.se_apoya_en && (
          <span className="min-w-0 truncate text-xs text-gray-500">
            Se apoya en: {s.se_apoya_en}
          </span>
        )}
      </div>
    </section>
  );
}
