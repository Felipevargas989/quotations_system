import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Send } from "lucide-react";
import { toast } from "../../components/toast/Toast";
import {
  escribirComoCliente,
  simularSilencio,
} from "../../services/conversaciones.service";
import { humanizeApiError } from "../../utils/apiErrors";

/** Ensayar (doc 28 §26): lo escrito entra al chat como si fuera el cliente. */
export default function CajaDelCliente({
  chat,
  atiendeBelia,
  esperando,
  onEnviado,
}: {
  readonly chat: number;
  readonly atiendeBelia: boolean;
  /** El último mensaje es del cliente. */
  readonly esperando: boolean;
  readonly onEnviado: () => unknown;
}) {
  const [texto, setTexto] = useState("");
  const enviar = useMutation({
    mutationFn: () => escribirComoCliente(chat, texto.trim()),
    onSuccess: () => setTexto(""),
    onError: (e) => toast.error(humanizeApiError(e, "No se pudo enviar")),
    onSettled: onEnviado,
  });
  const callar = useMutation({
    mutationFn: () => simularSilencio(chat),
    onSuccess: ({ hizo }) =>
      toast.success(
        hizo === "recordado"
          ? "Pasaron unas 20 horas: BelIA le escribió"
          : "Pasó el plazo: el chat se cerró solo",
      ),
    onError: (e) => toast.error(humanizeApiError(e, "No se pudo simular")),
    onSettled: onEnviado,
  });
  const puede = Boolean(texto.trim()) && !enviar.isPending;

  return (
    <form
      className="p-3 bg-violet-50 border-t border-violet-200"
      onSubmit={(e) => {
        e.preventDefault();
        if (puede) enviar.mutate();
      }}
    >
      <p role="status" className="text-xs text-violet-800 mb-1.5">
        {!atiendeBelia
          ? "Este chat lo atiende una persona: BelIA ya no contesta sola aquí."
          : esperando
            ? "BelIA está preparando su respuesta. Espera 10 segundos por si sigues escribiendo."
            : "Escribe como si fueras el cliente. BelIA contesta sola."}
        {!esperando && (
          <>
            {" "}
            <button
              type="button"
              disabled={callar.isPending}
              onClick={() => callar.mutate()}
              className="font-medium underline hover:text-violet-950 disabled:opacity-50"
            >
              Simular que no contesta
            </button>
          </>
        )}
      </p>
      <div className="flex items-end gap-2">
        <textarea
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing)
              return;
            e.preventDefault();
            if (puede) enviar.mutate();
          }}
          rows={2}
          maxLength={2000}
          readOnly={enviar.isPending}
          placeholder="Hola, busco una cabaña para…"
          aria-label="Mensaje del cliente"
          className="flex-1 min-w-0 resize-none px-3 py-2 border border-violet-300 rounded-lg text-sm bg-white"
        />
        <button
          type="submit"
          disabled={!puede}
          className="flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg bg-violet-600 text-white hover:bg-violet-700 disabled:opacity-50"
        >
          <Send className="w-4 h-4" />
          Enviar
        </button>
      </div>
    </form>
  );
}
