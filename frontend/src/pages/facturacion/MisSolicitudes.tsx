import { FileText, Receipt } from "lucide-react";
import SolicitudesDelTurno from "./SolicitudesDelTurno";

// LA PESTAÑA RECEPCIÓN PARA RECEPCIÓN (Felipe, 09-12-2026: *"recepción
// debería verlo… no aprobar, sino que solicitar documentos"*). Quien vende
// con el tarifario pero no aprueba ve aquí cómo pedir la boleta o la
// factura y cómo va cada solicitud de su turno. No emite ni rechaza: eso
// sigue en «Aprobar y emitir solicitudes» (doc 19 §9.45).

export default function MisSolicitudes({
  onSolicitar,
}: {
  onSolicitar: (tipo: "boleta" | "factura") => void;
}) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => onSolicitar("boleta")}
          className="flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-700"
        >
          <Receipt size={15} /> Solicitar boleta
        </button>
        <button
          type="button"
          onClick={() => onSolicitar("factura")}
          className="flex items-center gap-1.5 rounded-lg border border-blue-600 px-3 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-50"
        >
          <FileText size={15} /> Solicitar factura
        </button>
        <span className="text-xs text-gray-500">
          La emite Felipe, operaciones o la administración.
        </span>
      </div>
      <SolicitudesDelTurno
        origen="recepcion"
        vacio="Aún no hay solicitudes en este turno."
      />
    </div>
  );
}
