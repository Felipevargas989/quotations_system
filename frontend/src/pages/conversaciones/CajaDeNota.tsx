import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { StickyNote } from "lucide-react";
import { toast } from "../../components/toast/Toast";
import { useAuth } from "../../contexts/AuthContext";
import { anotar } from "../../services/conversaciones.service";
import { humanizeApiError } from "../../utils/apiErrors";
import { guardarBorrador, leerBorrador } from "./borradores";

/** La nota interna: ámbar, para no confundirla con la respuesta. Tiene su
 *  propio borrador: lo escrito aquí no pasa a la otra caja. */
export default function CajaDeNota({
  chat,
  onGuardada,
}: {
  readonly chat: number;
  readonly onGuardada: () => unknown;
}) {
  const { user } = useAuth();
  const quien = user?.id ?? "";
  const llave = `${String(chat)}:nota`;
  const [texto, setTexto] = useState(() => leerBorrador(quien, llave));
  const escribir = (t: string) => {
    setTexto(t);
    guardarBorrador(quien, llave, t);
  };
  const guardar = useMutation({
    mutationFn: () => anotar(chat, texto.trim()),
    onSuccess: () => escribir(""),
    onError: (e) => toast.error(humanizeApiError(e, "No se guardó la nota")),
    onSettled: onGuardada,
  });
  const puede = Boolean(texto.trim()) && !guardar.isPending;

  return (
    <form
      className="p-3 bg-amber-50"
      onSubmit={(e) => {
        e.preventDefault();
        if (puede) guardar.mutate();
      }}
    >
      <p className="text-xs text-amber-800 mb-1.5">
        Solo la ve el equipo. El cliente no la recibe.
      </p>
      <div className="flex items-end gap-2">
        <textarea
          value={texto}
          onChange={(e) => escribir(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing)
              return;
            e.preventDefault();
            if (puede) guardar.mutate();
          }}
          rows={2}
          maxLength={2000}
          readOnly={guardar.isPending}
          placeholder="Escribe una nota para el equipo…"
          aria-label="Nota interna"
          className="flex-1 min-w-0 resize-none px-3 py-2 border border-amber-300 rounded-lg text-sm bg-white"
        />
        <button
          type="submit"
          disabled={!puede}
          className="flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg bg-amber-600 text-white hover:bg-amber-700 disabled:opacity-50"
        >
          <StickyNote className="w-4 h-4" />
          {guardar.isPending ? "Guardando…" : "Anotar"}
        </button>
      </div>
    </form>
  );
}
