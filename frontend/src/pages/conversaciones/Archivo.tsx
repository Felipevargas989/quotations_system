import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Megaphone, Paperclip } from "lucide-react";
import FileViewLink from "../../components/FileViewLink";
import Modal from "../../components/Modal";
import { toast } from "../../components/toast/Toast";
import {
  getArchivo,
  type Adjunto,
} from "../../services/conversaciones.service";
import { humanizeApiError } from "../../utils/apiErrors";
import { comoSeVe, nombreDelAdjunto } from "./conversaciones";

/** Una foto, un audio o un documento del chat. El enlace se pide al abrirlo
 *  y dura unos minutos. */
export default function Archivo({
  chat,
  mensaje,
  cual,
  adjunto: a,
  claro = false,
}: {
  readonly chat: number;
  readonly mensaje: number;
  readonly cual: number;
  readonly adjunto: Adjunto;
  /** Sobre un globo oscuro. */
  readonly claro?: boolean;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const abrir = useMutation({
    mutationFn: () => getArchivo(chat, mensaje, cual),
    onSuccess: (r) => setUrl(r.url),
    onError: (e) => toast.error(humanizeApiError(e, "No se pudo abrir")),
  });
  const anuncio = a.tipo === "anuncio";
  const nombre = anuncio
    ? `Respondió el anuncio${a.titulo ? ` «${a.titulo}»` : ""}`
    : // Lo que mandamos dice cómo se llama.
      (a.titulo ?? nombreDelAdjunto(a.tipo));
  const Icono = anuncio ? Megaphone : Paperclip;
  const cerrar = () => setUrl(null);
  const clase = url && comoSeVe(a.tipo, url);

  return (
    <div className="flex items-center gap-1.5 mt-1">
      <Icono
        className={`w-3.5 h-3.5 shrink-0 ${anuncio ? "text-violet-700" : ""}`}
      />
      {a.se_abre ? (
        <button
          type="button"
          disabled={abrir.isPending}
          onClick={() => abrir.mutate()}
          className={`text-left underline disabled:opacity-50 ${claro ? "text-white" : "text-blue-700"}`}
        >
          {abrir.isPending ? "Abriendo…" : nombre}
        </button>
      ) : (
        nombre
      )}
      {url && clase === "visor" && (
        <FileViewLink
          url={url}
          title={nombre}
          boton=""
          claseDelBoton="hidden"
          abrirAlMontar
          alCerrar={cerrar}
        />
      )}
      {url && clase !== "visor" && (
        <Modal titulo={nombre} ancho="max-w-lg" onCerrar={cerrar}>
          <div className="p-5 text-sm">
            {clase === "audio" ? (
              <audio src={url} controls autoPlay className="w-full" />
            ) : clase === "video" ? (
              <video src={url} controls className="w-full max-h-[70vh]" />
            ) : (
              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-blue-700 underline"
              >
                Abrir en otra pestaña
              </a>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
