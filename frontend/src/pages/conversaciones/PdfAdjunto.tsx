import { FileText, X } from "lucide-react";
import FileViewLink from "../../components/FileViewLink";
import type { PdfDeRespuesta } from "../../services/conversaciones.service";

/** El PDF que va a salir con el mensaje (doc 28 §41): se ve antes de mandarlo
 *  y, si se puede, se quita. */
export default function PdfAdjunto({
  pdf,
  onQuitar,
}: {
  readonly pdf: PdfDeRespuesta;
  readonly onQuitar?: () => void;
}) {
  return (
    <div className="flex items-center gap-2 max-w-full w-fit rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs">
      <FileText className="w-4 h-4 shrink-0 text-red-600" />
      <span className="min-w-0 truncate font-medium text-gray-900">
        {pdf.nombre}
      </span>
      <FileViewLink
        url={pdf.ruta}
        title={pdf.nombre}
        claseDelBoton="shrink-0 font-medium text-blue-700 hover:underline"
      />
      {onQuitar && (
        <button
          type="button"
          onClick={onQuitar}
          aria-label="Quitar el PDF"
          className="shrink-0 p-0.5 rounded text-gray-500 hover:text-red-700"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}
