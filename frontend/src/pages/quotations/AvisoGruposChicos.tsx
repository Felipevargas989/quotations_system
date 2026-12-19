import { BedDouble, UtensilsCrossed, Users } from "lucide-react";
import { urlAbsoluta } from "../../utils/urls";

/** El aviso que reemplaza el envío cuando el grupo es chico: no se arma
 *  cotización de evento; se ofrece reservar cabaña y ver la carta. Cada
 *  botón sale solo si la empresa puso su enlace en Mi empresa. */
export default function AvisoGruposChicos({
  minimo,
  enlaceReservas,
  enlaceCarta,
}: {
  minimo: number;
  enlaceReservas?: string | null;
  enlaceCarta?: string | null;
}) {
  const boton =
    "inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold transition-colors";
  return (
    <div
      id="aviso-grupos-chicos"
      role="alert"
      className="rounded-xl border border-amber-300 bg-amber-50 p-4 space-y-3"
    >
      <div className="flex gap-2.5">
        <Users className="h-5 w-5 shrink-0 text-amber-600 mt-0.5" />
        <div>
          <p className="text-sm font-semibold text-amber-900">
            Cotizamos eventos desde {minimo} personas.
          </p>
          <p className="text-sm text-amber-800">
            Para grupos más chicos te esperamos igual: reserva tu cabaña o ven
            al restaurante.
          </p>
        </div>
      </div>
      {(enlaceReservas || enlaceCarta) && (
        <div className="flex flex-col sm:flex-row gap-2">
          {enlaceReservas && (
            <a
              href={urlAbsoluta(enlaceReservas)}
              target="_blank"
              rel="noopener noreferrer"
              className={`${boton} bg-amber-600 text-white hover:bg-amber-700`}
            >
              <BedDouble className="h-4 w-4" />
              Reservar cabaña
            </a>
          )}
          {enlaceCarta && (
            <a
              href={urlAbsoluta(enlaceCarta)}
              target="_blank"
              rel="noopener noreferrer"
              className={`${boton} border border-amber-300 bg-white text-amber-800 hover:bg-amber-100`}
            >
              <UtensilsCrossed className="h-4 w-4" />
              Ver la carta
            </a>
          )}
        </div>
      )}
    </div>
  );
}
