import { useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Send } from "lucide-react";
import { toast } from "../../components/toast/Toast";
import { useAuth } from "../../contexts/AuthContext";
import {
  avisarQueEscribo,
  getRespuestas,
  responder,
  type RespuestaGuardada,
  type SugerenciaDeBelia,
} from "../../services/conversaciones.service";
import { humanizeApiError } from "../../utils/apiErrors";
import { matchesSearch } from "../../utils/searchMatch";
import Respuestas from "./Respuestas";
import Sugerencia from "./Sugerencia";
import { guardarBorrador, leerBorrador } from "./borradores";
import { insertarRespuesta, loQueSigueALaBarra } from "./conversaciones";

/** Cada cuánto se avisa a los demás mientras se escribe. El motor lo da por
 *  terminado a los 12 segundos (`ESCRIBIENDO_MS`). */
const AVISAR_CADA_MS = 5000;

/** Donde se escribe: guarda lo que queda a medias y trae las respuestas
 *  guardadas con «/». */
export default function CajaDeRespuesta({
  chat,
  activo,
  esperaRespuesta,
  aviso,
  onEnviado,
}: {
  readonly chat: number;
  readonly activo: boolean;
  /** El mensaje del cliente que sigue sin respuesta, si lo hay. */
  readonly esperaRespuesta: number | null;
  readonly aviso: React.ReactNode;
  readonly onEnviado: () => unknown;
}) {
  const { user } = useAuth();
  const quien = user?.id ?? "";
  const [texto, setTexto] = useState(() => leerBorrador(quien, chat));
  const [elegida, setElegida] = useState(0);
  const [sinLista, setSinLista] = useState(false);
  const [verRespuestas, setVerRespuestas] = useState(false);
  // De qué sugerencia partió lo que está en la caja: se guarda con ella.
  const llaveDeOrigen = `${String(chat)}:sugerencia`;
  const origen = () => Number(leerBorrador(quien, llaveDeOrigen)) || undefined;
  const caja = useRef<HTMLTextAreaElement>(null);
  const avisado = useRef(0);

  const escribir = (t: string) => {
    setTexto(t);
    setElegida(0);
    setSinLista(false);
    guardarBorrador(quien, chat, t);
    if (!t.trim()) guardarBorrador(quien, llaveDeOrigen, "");
    if (t.trim() && Date.now() - avisado.current > AVISAR_CADA_MS) {
      avisado.current = Date.now();
      // Es solo un aviso: si falla, se sigue escribiendo igual.
      avisarQueEscribo(chat).catch(() => undefined);
    }
  };

  const { data: respuestas = [] } = useQuery({
    queryKey: ["respuestas-guardadas"],
    queryFn: getRespuestas,
    staleTime: 60_000,
  });
  const buscada = loQueSigueALaBarra(texto);
  const calzan =
    buscada === null || sinLista
      ? []
      : respuestas.filter((r) => matchesSearch(buscada, r.atajo)).slice(0, 6);

  const enviar = useMutation({
    mutationFn: (t: string) => responder(chat, t.trim(), origen()),
    // Fuera de la caja mientras sale: si se cambia de chat y se vuelve, no
    // se manda dos veces. Si no salió, se repone.
    onMutate: () => guardarBorrador(quien, chat, ""),
    onSuccess: (r, t) => {
      if (r.enviado) {
        setTexto("");
        guardarBorrador(quien, llaveDeOrigen, "");
      } else {
        setTexto(t);
        guardarBorrador(quien, chat, t);
        toast.error(r.motivo ?? "El mensaje no salió");
      }
    },
    onError: (e, t) => {
      setTexto(t);
      guardarBorrador(quien, chat, t);
      toast.error(humanizeApiError(e, "No se pudo enviar el mensaje"));
    },
    onSettled: onEnviado,
  });
  const puedeEnviar = Boolean(texto.trim()) && !enviar.isPending && activo;

  const usar = (r: RespuestaGuardada) => {
    escribir(insertarRespuesta(texto, r.texto));
    caja.current?.focus();
  };

  const partirDe = (s: SugerenciaDeBelia) =>
    guardarBorrador(quien, llaveDeOrigen, String(s.id));

  const alTeclear = (e: React.KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return;
    if (calzan.length > 0) {
      const paso = { ArrowDown: 1, ArrowUp: -1 }[e.key];
      if (paso) {
        e.preventDefault();
        setElegida((n) => (n + paso + calzan.length) % calzan.length);
        return;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        usar(calzan[elegida] ?? calzan[0]);
        return;
      }
      if (e.key === "Escape") {
        setSinLista(true);
        return;
      }
    }
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (puedeEnviar) enviar.mutate(texto);
    }
  };

  return (
    <>
      {/* Con algo escrito en la caja, manda lo de la persona. */}
      {activo && esperaRespuesta !== null && !texto.trim() && (
        <Sugerencia
          chat={chat}
          ultimoMensaje={esperaRespuesta}
          enviando={enviar.isPending}
          onEnviar={(s) => {
            partirDe(s);
            enviar.mutate(s.texto);
          }}
          onCorregir={(s) => {
            partirDe(s);
            escribir(s.texto);
            caja.current?.focus();
          }}
        />
      )}
      <form
        className="p-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (puedeEnviar) enviar.mutate(texto);
        }}
      >
        {calzan.length > 0 && (
          <ul
            role="listbox"
            aria-label="Respuestas guardadas"
            className="mb-2 max-h-48 overflow-y-auto border border-gray-200 rounded-lg py-1"
          >
            {calzan.map((r, i) => (
              <li
                key={r.id}
                role="option"
                aria-selected={i === elegida}
                // Antes que la caja pierda el foco.
                onMouseDown={(e) => {
                  e.preventDefault();
                  usar(r);
                }}
                onMouseEnter={() => setElegida(i)}
                className={`px-3 py-2 text-sm cursor-pointer ${i === elegida ? "bg-blue-50" : ""}`}
              >
                <p className="font-medium text-gray-900">/{r.atajo}</p>
                <p className="text-xs text-gray-500 truncate">{r.texto}</p>
              </li>
            ))}
          </ul>
        )}
        <div className="flex items-center gap-2 text-xs mb-1.5">
          {aviso}
          <span className="flex-1" />
          <button
            type="button"
            onClick={() => setVerRespuestas(true)}
            className="text-blue-700 hover:underline whitespace-nowrap"
          >
            Respuestas guardadas ( / )
          </button>
        </div>
        <div className="flex items-end gap-2">
          <textarea
            ref={caja}
            value={texto}
            onChange={(e) => escribir(e.target.value)}
            onKeyDown={alTeclear}
            rows={2}
            maxLength={2000}
            disabled={!activo}
            readOnly={enviar.isPending}
            placeholder="Escribe tu respuesta…"
            aria-label="Respuesta"
            className="flex-1 min-w-0 resize-none px-3 py-2 border border-gray-300 rounded-lg text-sm disabled:bg-gray-100"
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
      {/* Fuera del formulario: guardar una respuesta no puede enviar el chat. */}
      {verRespuestas && (
        <Respuestas
          respuestas={respuestas}
          onCerrar={() => setVerRespuestas(false)}
        />
      )}
    </>
  );
}
