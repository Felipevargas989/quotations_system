import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Mail } from "lucide-react";
import Modal from "../../components/Modal";
import { getCorreoCompleto } from "../../services/conversaciones.service";
import { humanizeApiError } from "../../utils/apiErrors";

/** Lo que manda un desconocido no corre programas ni avisa que lo abrimos:
 *  sin permisos en el marco y sin bajar imágenes de afuera. */
const encerrado = (html: string) =>
  `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'"><body style="font-family:sans-serif;font-size:14px;margin:16px">${html}`;

/** El globo muestra solo lo nuevo; aquí está el correo tal como llegó, con la
 *  firma y lo citado (doc 28 §78). */
export default function CorreoCompleto({
  chat,
  mensaje,
  claro,
}: {
  readonly chat: number;
  readonly mensaje: number;
  /** Sobre un globo oscuro. */
  readonly claro?: boolean;
}) {
  const [abierto, setAbierto] = useState(false);
  const { data, error } = useQuery({
    queryKey: ["correo-completo", chat, mensaje],
    queryFn: () => getCorreoCompleto(chat, mensaje),
    enabled: abierto,
    staleTime: Infinity,
    retry: 1,
  });
  return (
    <>
      <button
        type="button"
        onClick={() => setAbierto(true)}
        className={`mt-1 flex items-center gap-1 text-xs hover:underline ${claro ? "text-blue-100" : "text-orange-700"}`}
      >
        <Mail className="h-3.5 w-3.5 shrink-0" /> Ver correo completo
      </button>
      {abierto && (
        <Modal
          titulo="Correo completo"
          ancho="max-w-3xl"
          onCerrar={() => setAbierto(false)}
        >
          {data ? (
            <iframe
              title="Correo completo"
              sandbox=""
              srcDoc={encerrado(data.html)}
              className="h-[65vh] w-full bg-white"
            />
          ) : (
            <p className="p-5 text-sm text-gray-600">
              {error
                ? humanizeApiError(error, "No se pudo abrir el correo")
                : "Abriendo…"}
            </p>
          )}
        </Modal>
      )}
    </>
  );
}
