import { CheckCircle } from "lucide-react";
import { urlAbsoluta } from "../../utils/urls";

/** La pantalla de «¡Solicitud enviada!» del formulario público. Salió de
 *  `CreateQuotationPublic` el 19-12-2026 para hacerle sitio al aviso de
 *  grupos chicos sin pasar las 800 líneas. */
export default function SolicitudEnviada({
  nombreEmpresa,
  sitioWeb,
  colorMarca,
  colorSobreMarca,
  onOtraSolicitud,
}: {
  nombreEmpresa?: string | null;
  sitioWeb?: string | null;
  colorMarca: string;
  colorSobreMarca: string;
  onOtraSolicitud: () => void;
}) {
  return (
    <div className="min-h-screen bg-gray-100 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-xl p-8 max-w-md w-full text-center">
        <div className="flex justify-center mb-4">
          <CheckCircle className="h-16 w-16 text-green-500" />
        </div>
        <h2 className="text-2xl font-bold text-gray-900 mb-3">
          ¡Solicitud enviada!
        </h2>
        <p className="text-gray-600 mb-6">
          Gracias por escribirnos. El equipo de {nombreEmpresa || "la empresa"}{" "}
          se pondrá en contacto contigo a la brevedad.
        </p>
        {/* DOS botones (Felipe, 05-09): volver a la web es EL camino
            — enviar otra solicitud, el raro. */}
        <div className="flex flex-col gap-2.5">
          {sitioWeb && (
            <a
              href={urlAbsoluta(sitioWeb)}
              style={{ backgroundColor: colorMarca, color: colorSobreMarca }}
              className="px-6 py-3 rounded-lg font-semibold hover:opacity-90 transition-all"
            >
              Volver a nuestra web
            </a>
          )}
          <button
            onClick={onOtraSolicitud}
            className="px-6 py-3 rounded-lg font-semibold border border-gray-300 text-gray-600 hover:bg-gray-50 transition-all"
          >
            Enviar otra solicitud
          </button>
        </div>
      </div>
    </div>
  );
}
