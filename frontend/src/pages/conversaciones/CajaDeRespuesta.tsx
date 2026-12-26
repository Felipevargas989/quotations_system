import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Send, Zap } from "lucide-react";
import { toast } from "../../components/toast/Toast";
import { useAuth } from "../../contexts/AuthContext";
import {
  avisarQueEscribo,
  getRespuestas,
  responder,
  type PdfDeRespuesta,
  type RespuestaGuardada,
  type SugerenciaDeBelia,
} from "../../services/conversaciones.service";
import { uploadArchivoDelChat } from "../../services/storage.service";
import { useArrastreDeArchivos } from "../../hooks/useArrastreDeArchivos";
import { humanizeApiError } from "../../utils/apiErrors";
import { achicarFoto } from "../../utils/achicarFoto";
import { matchesSearch } from "../../utils/searchMatch";
import Adjuntar from "./Adjuntar";
import Emoticones from "./Emoticones";
import PdfAdjunto from "./PdfAdjunto";
import Respuestas from "./Respuestas";
import Sugerencia from "./Sugerencia";
import { mostrarEnviando } from "./alInstante";
import { guardarBorrador, leerBorrador } from "./borradores";
import { insertarRespuesta, loQueSigueALaBarra } from "./conversaciones";

/** Lo que va con el mensaje. Con `id`, es el PDF de esa respuesta guardada;
 *  sin él, lo subió la persona (doc 28 §87). */
type Adjunto = { id?: number; pdf: PdfDeRespuesta };

/** Lo que sale, y la sugerencia de BelIA de la que partió. */
type Saliente = { texto: string; sugerencia?: number; adjunto?: Adjunto };

/** Cada cuánto se avisa a los demás mientras se escribe. El motor lo da por
 *  terminado a los 12 segundos (`ESCRIBIENDO_MS`). */
const AVISAR_CADA_MS = 5000;

const LARGO_MAXIMO = 2000;
const LARGO_DE_UN_CORREO = 6000;

/** Donde se escribe: guarda lo que queda a medias y trae las respuestas
 *  guardadas con «/». */
export default function CajaDeRespuesta({
  chat,
  activo,
  correo = false,
  esperaRespuesta,
  reserva = "",
  onEnviado,
}: {
  readonly chat: number;
  readonly activo: boolean;
  /** Se contesta por correo: cabe más texto. */
  readonly correo?: boolean;
  /** El mensaje del cliente que sigue sin respuesta, si lo hay. */
  readonly esperaRespuesta: number | null;
  /** En qué va la reserva del chat (`pasoDeLaReserva`). */
  readonly reserva?: string;
  readonly onEnviado: () => unknown;
}) {
  const largo = correo ? LARGO_DE_UN_CORREO : LARGO_MAXIMO;
  const { user, userName } = useAuth();
  const qc = useQueryClient();
  const quien = user?.id ?? "";
  const [texto, setTexto] = useState(() => leerBorrador(quien, chat));
  const [elegida, setElegida] = useState(0);
  const [sinLista, setSinLista] = useState(false);
  const [verRespuestas, setVerRespuestas] = useState(false);
  // De qué sugerencia partió lo que está en la caja: se guarda con ella.
  const llaveDeOrigen = `${String(chat)}:sugerencia`;
  const origen = () => Number(leerBorrador(quien, llaveDeOrigen)) || undefined;
  // El PDF que va con lo que está en la caja: también se guarda con ella.
  const llaveDelPdf = `${String(chat)}:pdf`;
  const [adjunto, setAdjunto] = useState<Adjunto | undefined>(() => {
    const guardado = leerBorrador(quien, llaveDelPdf);
    return guardado ? (JSON.parse(guardado) as Adjunto) : undefined;
  });
  const adjuntar = (a?: Adjunto) => {
    setAdjunto(a);
    guardarBorrador(quien, llaveDelPdf, a ? JSON.stringify(a) : "");
  };
  const caja = useRef<HTMLTextAreaElement>(null);
  const avisado = useRef(0);

  const escribir = (t: string) => {
    setTexto(t);
    setElegida(0);
    setSinLista(false);
    guardarBorrador(quien, chat, t);
    if (!t.trim()) {
      guardarBorrador(quien, llaveDeOrigen, "");
      // El de una respuesta guardada se va con su texto; lo subido se queda.
      if (adjunto?.id) adjuntar();
    }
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
      : respuestas
          .filter((r) => matchesSearch(buscada, r.atajo, r.texto))
          // Primero las que calzan por el nombre.
          .sort(
            (a, b) =>
              Number(matchesSearch(buscada, b.atajo)) -
              Number(matchesSearch(buscada, a.atajo)),
          )
          .slice(0, 6);

  /** Lo que no salió vuelve a la caja, antes de lo que se alcanzó a escribir. */
  const reponer = (m: Saliente) => {
    const despues = leerBorrador(quien, chat);
    const t = despues.trim() ? `${m.texto}\n${despues}` : m.texto;
    setTexto(t);
    guardarBorrador(quien, chat, t);
    guardarBorrador(
      quien,
      llaveDeOrigen,
      m.sugerencia ? String(m.sugerencia) : "",
    );
    adjuntar(m.adjunto);
  };

  const enviar = useMutation({
    mutationFn: (m: Saliente) =>
      responder(
        chat,
        m.texto.trim(),
        m.sugerencia,
        m.adjunto?.id ?? m.adjunto?.pdf,
      ),
    // Pasa al chat de inmediato y la caja queda libre. Si no salió, se repone.
    onMutate: (m) => {
      setTexto("");
      guardarBorrador(quien, chat, "");
      guardarBorrador(quien, llaveDeOrigen, "");
      adjuntar();
      return mostrarEnviando(
        qc,
        chat,
        m.texto.trim(),
        userName,
        m.adjunto?.pdf.nombre,
      );
    },
    onSuccess: (r, m) => {
      if (r.enviado) return;
      reponer(m);
      toast.error(r.motivo ?? "El mensaje no salió");
    },
    onError: (e, m) => {
      reponer(m);
      toast.error(humanizeApiError(e, "No se pudo enviar el mensaje"));
    },
    onSettled: onEnviado,
  });
  const subir = useMutation({
    mutationFn: async (archivo: File) => {
      const f = await achicarFoto(archivo);
      const r = await uploadArchivoDelChat(f, chat);
      if (!r.url) throw new Error(r.error ?? "No se pudo adjuntar");
      return { nombre: f.name, ruta: r.url };
    },
    onSuccess: (pdf) => {
      adjuntar({ pdf });
      caja.current?.focus();
    },
    onError: (e) => toast.error(humanizeApiError(e, "No se pudo adjuntar")),
  });
  const recibir = ([archivo, ...otros]: File[]) => {
    if (!archivo || !activo || subir.isPending) return;
    if (otros.length) toast.warn("Va uno por mensaje: quedó el primero");
    subir.mutate(archivo);
  };
  const { arrastrando, zona } = useArrastreDeArchivos(recibir, {
    desactivado: !activo,
  });
  // Una foto o un PDF puede ir sin texto.
  const puedeEnviar =
    Boolean(texto.trim() || (adjunto && !adjunto.id)) &&
    !enviar.isPending &&
    !subir.isPending &&
    activo;

  const usar = (r: RespuestaGuardada) => {
    escribir(insertarRespuesta(texto, r.texto));
    if (r.pdf) adjuntar({ id: r.id, pdf: r.pdf });
    caja.current?.focus();
  };

  /** Donde está el cursor, o encima de lo marcado. */
  const ponerEmoji = (emoji: string) => {
    const c = caja.current;
    const desde = c?.selectionStart ?? texto.length;
    const nuevo =
      texto.slice(0, desde) + emoji + texto.slice(c?.selectionEnd ?? desde);
    if (nuevo.length > largo) return;
    escribir(nuevo);
    requestAnimationFrame(() => {
      c?.focus();
      c?.setSelectionRange(desde + emoji.length, desde + emoji.length);
    });
  };

  const elDe = (s: SugerenciaDeBelia): Adjunto | undefined =>
    s.respuesta_id && s.respuesta?.pdf
      ? { id: s.respuesta_id, pdf: s.respuesta.pdf }
      : undefined;

  const mandar = () => {
    if (puedeEnviar) enviar.mutate({ texto, sugerencia: origen(), adjunto });
  };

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
      mandar();
    }
  };

  return (
    <>
      {/* Con algo escrito en la caja, manda lo de la persona. */}
      {activo &&
        esperaRespuesta !== null &&
        !texto.trim() &&
        !adjunto &&
        !subir.isPending &&
        !enviar.isPending && (
          <Sugerencia
            chat={chat}
            ultimoMensaje={esperaRespuesta}
            reserva={reserva}
            onEnviar={(s) =>
              enviar.mutate({
                texto: s.texto,
                sugerencia: s.id,
                adjunto: elDe(s),
              })
            }
            onCorregir={(s) => {
              guardarBorrador(quien, llaveDeOrigen, String(s.id));
              escribir(s.texto);
              adjuntar(elDe(s));
              caja.current?.focus();
            }}
          />
        )}
      <form
        {...zona}
        className={`p-3 ${arrastrando ? "bg-emerald-50 ring-2 ring-inset ring-emerald-300" : ""}`}
        onSubmit={(e) => {
          e.preventDefault();
          mandar();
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
                <p className="font-medium text-gray-900 first-letter:uppercase">
                  {r.atajo}
                </p>
                <p className="text-xs text-gray-500 truncate">{r.texto}</p>
              </li>
            ))}
          </ul>
        )}
        {adjunto && (
          <div className="mb-1.5">
            <PdfAdjunto pdf={adjunto.pdf} onQuitar={() => adjuntar()} />
          </div>
        )}
        <div className="flex items-start gap-2">
          {/* La llave cambia al enviar: el panel se cierra. */}
          <Emoticones
            key={enviar.submittedAt}
            desactivado={!activo}
            onElegir={ponerEmoji}
          />
          <Adjuntar
            desactivado={!activo}
            subiendo={subir.isPending}
            onElegir={(f) => recibir([f])}
          />
          <button
            type="button"
            onClick={() => setVerRespuestas(true)}
            aria-label="Respuestas guardadas"
            title="Respuestas guardadas"
            className="shrink-0 p-2 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100"
          >
            <Zap className="w-5 h-5" />
          </button>
          <textarea
            ref={caja}
            value={texto}
            onChange={(e) => escribir(e.target.value)}
            onKeyDown={alTeclear}
            onPaste={(e) => {
              const pegados = [...e.clipboardData.files];
              if (!pegados.length) return;
              e.preventDefault();
              recibir(pegados);
            }}
            rows={2}
            maxLength={largo}
            disabled={!activo}
            placeholder="Escribe tu respuesta, o / para las guardadas"
            aria-label="Respuesta"
            className="flex-1 min-w-0 resize-none px-3 py-2 border border-gray-300 rounded-lg text-sm disabled:bg-gray-100"
          />
          <button
            type="submit"
            disabled={!puedeEnviar}
            aria-label="Enviar"
            className="self-end flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">
              {enviar.isPending ? "Enviando…" : "Enviar"}
            </span>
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
