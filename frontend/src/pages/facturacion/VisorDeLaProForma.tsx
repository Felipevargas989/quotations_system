import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Download } from "lucide-react";
import Modal from "../../components/Modal";

// LA PRO FORMA, PARA VERLA (doc 19 §9.63; Felipe, 02-12: *"no es necesario
// que se guarde, solamente es para verla"*). El PDF que armó el motor se
// abre en una ventana sobre la revisión, con el visor del navegador
// (páginas, zoom), igual que «Ver» de `FileViewLink`. No queda guardado en
// ninguna parte; «Descargar» está por si se la quieren mandar al cliente.
// `FileViewLink` no sirve aquí: abre archivos guardados en el balde (pide un
// enlace firmado) y la pro forma no se guarda.

export default function VisorDeLaProForma({
  pdf,
  archivo,
  que = "la pro forma",
  onCerrar,
}: {
  readonly pdf: Blob;
  readonly archivo: string;
  /** §9.83: también la nota de venta de «Emitidos». */
  readonly que?: string;
  readonly onCerrar: () => void;
}) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    const u = URL.createObjectURL(pdf);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [pdf]);

  return createPortal(
    <Modal
      titulo={<span className="block truncate text-base">{archivo}</span>}
      ancho="max-w-4xl"
      altoFijo
      onCerrar={onCerrar}
      acciones={
        url && (
          <a
            href={url}
            download={archivo}
            className="mr-2 flex items-center gap-1 text-sm font-semibold text-blue-600 hover:text-blue-800"
          >
            <Download size={15} /> Descargar
          </a>
        )
      }
    >
      {url ? (
        <iframe
          src={url}
          title={que === "la pro forma" ? "Pro forma" : archivo}
          className="h-full min-h-[60vh] w-full"
        />
      ) : (
        <div className="flex h-40 items-center justify-center text-sm text-gray-500">
          Preparando {que}…
        </div>
      )}
    </Modal>,
    document.body,
  );
}
