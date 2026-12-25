import { useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Search } from "lucide-react";
import ConfirmInline from "../../components/ConfirmInline";
import Interruptor from "../../components/Interruptor";
import Modal from "../../components/Modal";
import { toast } from "../../components/toast/Toast";
import { useAuth } from "../../contexts/AuthContext";
import {
  borrarRespuesta,
  guardarRespuesta,
  type PdfDeRespuesta,
  type RespuestaGuardada,
} from "../../services/conversaciones.service";
import { uploadPdfDeRespuesta } from "../../services/storage.service";
import { humanizeApiError } from "../../utils/apiErrors";
import { matchesSearch } from "../../utils/searchMatch";
import PdfAdjunto from "./PdfAdjunto";

const VACIA = {
  id: undefined as number | undefined,
  atajo: "",
  texto: "",
  pdf: null as PdfDeRespuesta | null,
  belia: false,
  cuando: "",
};
const MAXIMO = 5 * 1024 * 1024;

/** Los textos que el equipo repite, con su PDF. Son de todos los que
 *  atienden; cuáles usa BelIA lo decide quien le enseña (doc 28 §41 y §43). */
export default function Respuestas({
  respuestas,
  onCerrar,
}: {
  readonly respuestas: RespuestaGuardada[];
  readonly onCerrar: () => void;
}) {
  const qc = useQueryClient();
  const ensena = useAuth().permisos.includes("belia_ensenar");
  const archivo = useRef<HTMLInputElement>(null);
  const [escrita, setEscrita] = useState(VACIA);
  const [busqueda, setBusqueda] = useState("");
  const visibles = respuestas.filter((r) =>
    matchesSearch(busqueda, r.atajo, r.texto),
  );
  const [borrando, setBorrando] = useState<number | null>(null);
  const ponerAlDia = (lista: RespuestaGuardada[]) =>
    qc.setQueryData(["respuestas-guardadas"], lista);

  const guardar = useMutation({
    mutationFn: () => {
      const { belia, cuando, ...resto } = escrita;
      return guardarRespuesta(ensena ? { ...resto, belia, cuando } : resto);
    },
    onSuccess: (lista) => {
      ponerAlDia(lista);
      setEscrita(VACIA);
      toast.success("Respuesta guardada");
    },
    onError: (e) => toast.error(humanizeApiError(e, "No se pudo guardar")),
  });
  const subir = useMutation({
    mutationFn: async (f: File) => {
      if (f.type !== "application/pdf") throw new Error("Tiene que ser un PDF");
      if (f.size > MAXIMO) throw new Error("El PDF pesa más de 5 MB");
      const r = await uploadPdfDeRespuesta(f);
      if (!r.url) throw new Error(r.error ?? "No se pudo subir");
      return { nombre: f.name, ruta: r.url };
    },
    onSuccess: (pdf) => setEscrita((e) => ({ ...e, pdf })),
    onError: (e) => toast.error(humanizeApiError(e, "No se pudo subir")),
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
        <div className="relative">
          <Search
            size={14}
            className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
          />
          <input
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar por nombre o texto…"
            aria-label="Buscar respuesta"
            className="w-full pl-8 pr-3 py-1.5 border border-gray-300 rounded-lg text-sm"
          />
        </div>
        {/* La lista se desplaza sola: el formulario queda siempre a la vista. */}
        <ul className="divide-y divide-gray-100 border border-gray-200 rounded-xl max-h-80 overflow-y-auto">
          {visibles.length === 0 && (
            <li className="px-3 py-3 text-sm text-gray-500">
              {respuestas.length
                ? "Ninguna calza con esa búsqueda."
                : "Todavía no hay ninguna."}
            </li>
          )}
          {visibles.map((r) => (
            <li key={r.id} className="px-3 py-2.5 text-sm">
              <div className="flex items-center gap-3">
                <span className="font-medium text-gray-900 truncate first-letter:uppercase">
                  {r.atajo}
                </span>
                {r.pdf && (
                  <span className="shrink-0 px-2 py-0.5 rounded-full border border-red-200 bg-red-50 text-xs text-red-700">
                    PDF
                  </span>
                )}
                {r.belia && (
                  <span className="shrink-0 px-2 py-0.5 rounded-full border border-violet-200 bg-violet-50 text-xs text-violet-800">
                    BelIA
                  </span>
                )}
                <span className="flex-1" />
                {/* Lo que BelIA manda sola lo cambia solo quien le enseña. */}
                {r.belia && !ensena ? null : borrando === r.id ? (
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
                      onClick={() =>
                        setEscrita({ ...r, cuando: r.cuando ?? "" })
                      }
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
          <input
            ref={archivo}
            type="file"
            accept="application/pdf"
            hidden
            aria-label="PDF de la respuesta"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) subir.mutate(f);
            }}
          />
          <div className="flex items-center gap-3 text-sm">
            {escrita.pdf && (
              <PdfAdjunto
                pdf={escrita.pdf}
                onQuitar={() => setEscrita({ ...escrita, pdf: null })}
              />
            )}
            <button
              type="button"
              disabled={subir.isPending}
              onClick={() => archivo.current?.click()}
              className="shrink-0 text-blue-700 hover:underline disabled:opacity-50"
            >
              {subir.isPending
                ? "Subiendo…"
                : escrita.pdf
                  ? "Cambiar"
                  : "+ Adjuntar PDF"}
            </button>
          </div>
          {ensena && (
            <div className="rounded-lg border border-violet-200 bg-violet-50 px-3 py-2.5 space-y-2">
              <div className="flex items-center justify-between gap-3 text-sm font-medium text-violet-900">
                BelIA puede usarla
                <Interruptor
                  prendido={escrita.belia}
                  onCambiar={(belia) => setEscrita({ ...escrita, belia })}
                  etiqueta="BelIA puede usarla"
                />
              </div>
              {escrita.belia && (
                <label className="block text-xs font-medium text-violet-900">
                  Cuándo la usa
                  <input
                    value={escrita.cuando}
                    onChange={(e) =>
                      setEscrita({ ...escrita, cuando: e.target.value })
                    }
                    maxLength={300}
                    placeholder="Un club de adulto mayor pregunta por venir por el día"
                    className="mt-1 w-full px-3 py-1.5 border border-violet-200 rounded-lg bg-white text-sm font-normal text-gray-900"
                  />
                </label>
              )}
            </div>
          )}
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
                (escrita.belia && !escrita.cuando.trim()) ||
                subir.isPending ||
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
