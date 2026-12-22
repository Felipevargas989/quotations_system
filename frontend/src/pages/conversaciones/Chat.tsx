import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, ArrowLeft, Paperclip, Send } from "lucide-react";
import { toast } from "../../components/toast/Toast";
import {
  cambiarEstado,
  getChat,
  marcarLeida,
  responder,
  type Canal,
  type Conversacion,
  type Mensaje,
} from "../../services/conversaciones.service";
import { humanizeApiError } from "../../utils/apiErrors";
import {
  CANAL,
  horaDe,
  horasParaResponder,
  nombreDe,
  nombreDelAdjunto,
  porDia,
  quienEscribio,
} from "./conversaciones";

const globo = (m: Mensaje) => {
  if (m.estado === "fallo") return "bg-red-50 border-red-200 text-red-900";
  if (m.sentido === "entra") return "bg-white border-gray-200 text-gray-900";
  if (m.autor === "belia")
    return "bg-violet-50 border-violet-200 text-violet-950";
  if (m.autor === "afuera")
    return "bg-slate-100 border-slate-200 text-gray-900";
  return "bg-blue-50 border-blue-200 text-blue-950";
};

function Globo({
  m,
  contacto,
}: {
  readonly m: Mensaje;
  readonly contacto: string;
}) {
  return (
    <div
      className={`flex ${m.sentido === "entra" ? "justify-start" : "justify-end"}`}
    >
      <div
        className={`max-w-[80%] rounded-2xl border px-3 py-2 text-sm ${globo(m)}`}
      >
        <p className="text-[11px] text-gray-500 mb-0.5">
          {quienEscribio(m, contacto)} · {horaDe(m.enviado_en)}
          {m.estado === "enviando" && " · enviando…"}
        </p>
        {m.estado === "borrado" ? (
          <p className="italic text-gray-500">Mensaje borrado</p>
        ) : (
          <>
            {m.texto && (
              <p className="whitespace-pre-wrap break-words">{m.texto}</p>
            )}
            {m.adjuntos.map((a, i) => (
              <p key={i} className="flex items-center gap-1.5 mt-1">
                <Paperclip className="w-3.5 h-3.5 shrink-0" />
                {a.url ? (
                  <a
                    href={a.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-blue-700 underline"
                  >
                    {nombreDelAdjunto(a.tipo)}
                  </a>
                ) : (
                  nombreDelAdjunto(a.tipo)
                )}
              </p>
            ))}
          </>
        )}
        {m.estado === "fallo" && (
          <p className="flex items-start gap-1 mt-1 text-xs text-red-700">
            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-px" />
            No salió. {m.error}
          </p>
        )}
      </div>
    </div>
  );
}

/** El chat abierto: los mensajes y la caja para responder. */
export default function Chat({
  conversacion,
  canal,
  onVolver,
}: {
  readonly conversacion: Conversacion;
  readonly canal: Canal | undefined;
  readonly onVolver: () => void;
}) {
  const qc = useQueryClient();
  const { id, sin_leer: sinLeer } = conversacion;
  const [texto, setTexto] = useState("");
  const fin = useRef<HTMLDivElement>(null);
  const contacto = nombreDe(conversacion);
  const cerrada = conversacion.estado === "cerrada";

  const { data, isLoading, isError } = useQuery({
    queryKey: ["conversacion", id],
    queryFn: () => getChat(id),
    refetchInterval: 5000,
  });
  const mensajes = data?.mensajes ?? [];
  const ultimo = mensajes[mensajes.length - 1]?.id;

  useEffect(() => {
    fin.current?.scrollIntoView({ block: "nearest" });
  }, [ultimo]);

  // Con el chat a la vista, lo que llega queda leído.
  useEffect(() => {
    if (!sinLeer || !ultimo) return;
    void marcarLeida(id).then(() =>
      qc.invalidateQueries({ queryKey: ["conversaciones"] }),
    );
  }, [id, sinLeer, ultimo, qc]);

  const refrescar = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ["conversacion", id] }),
      qc.invalidateQueries({ queryKey: ["conversaciones"] }),
    ]);

  const enviar = useMutation({
    mutationFn: () => responder(id, texto.trim()),
    onSuccess: (r) => {
      // Si no salió, el texto se queda para corregirlo o repetirlo.
      if (r.enviado) setTexto("");
      else toast.error(r.motivo ?? "El mensaje no salió");
    },
    onError: (e) =>
      toast.error(humanizeApiError(e, "No se pudo enviar el mensaje")),
    onSettled: refrescar,
  });

  const estado = useMutation({
    mutationFn: () => cambiarEstado(id, cerrada ? "persona" : "cerrada"),
    onSuccess: () => {
      toast.success(cerrada ? "Chat reabierto" : "Chat cerrado");
      onVolver();
    },
    onError: (e) => toast.error(humanizeApiError(e, "No se pudo cambiar")),
    onSettled: refrescar,
  });

  const horas = horasParaResponder(conversacion.ultimo_del_cliente_en);
  const puedeEnviar =
    Boolean(texto.trim()) && !enviar.isPending && Boolean(canal?.activo);

  return (
    <section className="flex flex-col min-h-0 h-full" aria-label="Chat">
      <header className="flex items-center gap-2 px-4 py-3 border-b border-gray-200">
        <button
          type="button"
          onClick={onVolver}
          aria-label="Volver a la bandeja"
          className="lg:hidden p-1 rounded-lg text-gray-600 hover:bg-gray-100"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h2 className="font-semibold text-gray-900 truncate">{contacto}</h2>
        {canal && (
          <span
            className={`text-xs px-2 py-0.5 rounded-full border whitespace-nowrap ${CANAL[canal.tipo].chip}`}
          >
            {CANAL[canal.tipo].nombre}
          </span>
        )}
        <span className="flex-1" />
        <button
          type="button"
          disabled={estado.isPending}
          onClick={() => estado.mutate()}
          className="px-3 py-1.5 text-sm rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-50 whitespace-nowrap disabled:opacity-50"
        >
          {cerrada ? "Reabrir" : "Cerrar chat"}
        </button>
      </header>

      <div className="flex-1 min-h-0 overflow-y-auto bg-gray-50 px-4 py-3 space-y-3">
        {isLoading && <p className="text-sm text-gray-500">Cargando…</p>}
        {isError && (
          <p className="text-sm text-red-700">
            No se pudo cargar el chat. Se vuelve a intentar solo.
          </p>
        )}
        {porDia(mensajes).map((g) => (
          <div key={g.mensajes[0].id} className="space-y-2">
            <p className="text-center text-xs text-gray-500">{g.dia}</p>
            {g.mensajes.map((m) => (
              <Globo key={m.id} m={m} contacto={contacto} />
            ))}
          </div>
        ))}
        <div ref={fin} />
      </div>

      <form
        className="border-t border-gray-200 p-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (puedeEnviar) enviar.mutate();
        }}
      >
        <p
          className={`text-xs mb-1.5 ${horas ? "text-gray-500" : "text-amber-700"}`}
        >
          {!canal?.activo
            ? "Este canal está desconectado: no se puede responder."
            : horas
              ? `Quedan ${String(horas)} h para responder`
              : "Pasaron las 24 horas: Meta puede no dejar que salga"}
        </p>
        <div className="flex items-end gap-2">
          <textarea
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            onKeyDown={(e) => {
              if (
                e.key === "Enter" &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing
              ) {
                e.preventDefault();
                if (puedeEnviar) enviar.mutate();
              }
            }}
            rows={2}
            maxLength={2000}
            disabled={!canal?.activo}
            placeholder="Escribe tu respuesta…"
            aria-label="Respuesta"
            className="flex-1 resize-none px-3 py-2 border border-gray-300 rounded-lg text-sm disabled:bg-gray-100"
          />
          <button
            type="submit"
            disabled={!puedeEnviar}
            className="flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
          >
            <Send className="w-4 h-4" />
            {enviar.isPending ? "Enviando…" : "Enviar"}
          </button>
        </div>
      </form>
    </section>
  );
}
