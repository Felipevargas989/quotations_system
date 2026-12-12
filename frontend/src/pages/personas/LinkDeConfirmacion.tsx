import { hoyEnChile, hoyEnChileMas } from "../../utils/dates";
import BotonesDelLink from "./BotonesDelLink";
import { detalleDe, ESTADOS, estadoDePersona } from "./confirmaciones";
import { useConfirmaciones, usePrepararSolo } from "./useConfirmaciones";

// EL LINK DE CONFIRMACIÓN, EN LA FICHA (Felipe, 12-12-2026: «el botón de
// enviar debería estar en la ficha de cada persona»). Uno por persona, con
// todos sus turnos de los próximos 60 días. Sin turnos, no se muestra.

export default function LinkDeConfirmacion({
  personId,
}: {
  readonly personId: number;
}) {
  const { personas, sinLink, preparar } = useConfirmaciones(
    hoyEnChile(),
    hoyEnChileMas(60),
    personId,
  );
  usePrepararSolo(sinLink, preparar);
  const p = personas[0];
  if (!p) return null;
  const e = ESTADOS[estadoDePersona(p)];
  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-gray-200 px-4 py-3">
      <div>
        <p className="flex items-center gap-2 text-sm font-semibold text-gray-900">
          Link de confirmación
          <span
            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${e.chip}`}
          >
            {e.texto}
          </span>
        </p>
        <p className="mt-0.5 text-xs text-gray-600">
          {[
            p.turnos.length === 1
              ? "1 turno"
              : `${String(p.turnos.length)} turnos`,
            detalleDe(p),
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>
      <BotonesDelLink p={p} />
    </div>
  );
}
