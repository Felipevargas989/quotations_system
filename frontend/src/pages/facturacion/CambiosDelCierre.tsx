import type { CierreDeCaja } from "../../services/caja.service";
import { diaYHora } from "./horaDelCierre";
import { cambiosDelCierre } from "./lineasDelCierre";

// LO QUE SE CORRIGIÓ EN UN CIERRE, PLEGADO (doc 19 §9.90): cada cambio con
// quién y cuándo, en un solo lugar, para que la lista quede limpia.

export default function CambiosDelCierre({
  cierre,
}: {
  readonly cierre: CierreDeCaja;
}) {
  const cambios = cambiosDelCierre(cierre);
  if (cambios.length === 0) return null;
  return (
    <details className="text-sm">
      <summary className="cursor-pointer font-medium text-blue-700">
        Ver los cambios ({cambios.length})
      </summary>
      <ul className="mt-2 space-y-1 text-xs text-gray-600">
        {cambios.map((x) => (
          <li key={`${x.en}-${x.texto}`}>
            {x.texto} · {x.por ?? "—"}, {diaYHora(x.en)}
          </li>
        ))}
      </ul>
    </details>
  );
}
