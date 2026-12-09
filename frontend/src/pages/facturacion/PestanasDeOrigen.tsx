import type { DocumentoDeLaLista } from "../../services/documentosTributarios.service";
import {
  PESTANAS,
  type PestanaDeOrigen,
  cuantosPorPestana,
} from "./origenDeLaLista";

/** §9.70: Eventos, Cabañas, Recepción y Todo, con cuántos documentos del
 *  período tiene cada una. */
export default function PestanasDeOrigen({
  docs,
  valor,
  onCambio,
}: {
  readonly docs: readonly DocumentoDeLaLista[];
  readonly valor: PestanaDeOrigen;
  readonly onCambio: (p: PestanaDeOrigen) => void;
}) {
  const n = cuantosPorPestana(docs);
  return (
    <div role="tablist" className="flex gap-1 border-b border-gray-200">
      {PESTANAS.map((p) => (
        <button
          key={p.value}
          type="button"
          role="tab"
          aria-selected={valor === p.value}
          onClick={() => onCambio(p.value)}
          className={`-mb-px border-b-2 px-3 py-2 text-sm font-semibold ${valor === p.value ? "border-blue-600 text-blue-700" : "border-transparent text-gray-500 hover:text-gray-700"}`}
        >
          {p.label}
          <span
            className={`ml-1.5 rounded-full px-1.5 text-xs ${valor === p.value ? "bg-blue-100 text-blue-700" : "bg-gray-100 text-gray-500"}`}
          >
            {n[p.value]}
          </span>
        </button>
      ))}
    </div>
  );
}
