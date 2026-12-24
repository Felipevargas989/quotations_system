import type { Etiqueta } from "../../services/conversaciones.service";
import { ETIQUETA } from "./conversaciones";

/** Las etiquetas de un chat, iguales en la lista y en la ficha. */
export default function Etiquetas({
  etiquetas,
}: {
  readonly etiquetas: readonly Etiqueta[] | undefined;
}) {
  if (!etiquetas?.length) return null;
  return (
    <span className="flex flex-wrap gap-1 mt-1">
      {etiquetas.map((e) => (
        <span
          key={e}
          className={`rounded-full border px-1.5 text-[11px] font-medium whitespace-nowrap ${ETIQUETA[e].chip}`}
        >
          {ETIQUETA[e].nombre}
        </span>
      ))}
    </span>
  );
}
