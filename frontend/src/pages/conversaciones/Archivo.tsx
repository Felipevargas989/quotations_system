import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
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

const SE_VE = new Set(["image", "sticker", "video"]);
/** El enlace dura 5 minutos. */
const VIGENCIA = 4 * 60_000;

type Props = {
  readonly chat: number;
  readonly mensaje: number;
  readonly cual: number;
  readonly adjunto: Adjunto;
  /** Sobre un globo oscuro. */
  readonly claro?: boolean;
};

/** Una foto, un sticker, un gif o un video se ven en el mismo chat (doc 28
 *  §66). El alto es fijo: así el chat no salta mientras cargan. */
export default function Archivo(p: Props) {
  const { chat, mensaje, cual, adjunto: a } = p;
  const [fallo, setFallo] = useState(false);
  const [grande, setGrande] = useState(false);
  const seVe = SE_VE.has(a.tipo) && a.se_abre && !fallo;
  const { data, isError } = useQuery({
    queryKey: ["archivo-del-chat", chat, mensaje, cual],
    queryFn: () => getArchivo(chat, mensaje, cual),
    enabled: seVe,
    staleTime: VIGENCIA,
    gcTime: VIGENCIA,
    refetchOnWindowFocus: false,
    retry: 1,
  });
  if (!seVe || isError) return <ComoEnlace {...p} />;
  const nombre = a.titulo ?? nombreDelAdjunto(a.tipo);
  const deSticker = a.tipo === "sticker";
  const alto = deSticker ? "h-24 w-24" : "h-52 w-52 max-w-full";
  const caja = `${alto} mt-1 rounded-lg ${deSticker ? "object-contain" : "object-cover bg-gray-100"}`;
  if (!data) return <div className={`${alto} mt-1 rounded-lg bg-gray-100`} />;
  if (a.tipo === "video")
    return (
      <video
        src={data.url}
        controls
        preload="metadata"
        aria-label={nombre}
        onError={() => setFallo(true)}
        className={`${alto} mt-1 rounded-lg bg-black`}
      />
    );
  const imagen = (
    <img
      src={data.url}
      alt={nombre}
      onError={() => setFallo(true)}
      className={caja}
    />
  );
  if (deSticker) return imagen;
  return (
    <>
      <button
        type="button"
        onClick={() => setGrande(true)}
        title="Ver más grande"
        className="block"
      >
        {imagen}
      </button>
      {grande && (
        <FileViewLink
          url={data.url}
          title={nombre}
          boton=""
          claseDelBoton="hidden"
          abrirAlMontar
          alCerrar={() => setGrande(false)}
        />
      )}
    </>
  );
}

/** Lo demás se abre al pincharlo. El enlace se pide ahí y dura unos minutos. */
function ComoEnlace({ chat, mensaje, cual, adjunto: a, claro = false }: Props) {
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
