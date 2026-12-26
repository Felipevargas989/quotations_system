import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  getCorreosAfuera,
  type CorreoAfuera,
} from "../../services/conversaciones.service";
import { cuandoCorto } from "./conversaciones";

const CLASES: { id: CorreoAfuera["clase"]; nombre: string; chip: string }[] = [
  {
    id: "duda",
    nombre: "Dudosos",
    chip: "bg-amber-50 text-amber-800 border-amber-200",
  },
  {
    id: "aviso",
    nombre: "Avisos",
    chip: "bg-blue-50 text-blue-700 border-blue-200",
  },
  {
    id: "publicidad",
    nombre: "Publicidad",
    chip: "bg-gray-100 text-gray-700 border-gray-200",
  },
  {
    id: "rebote",
    nombre: "No llegaron",
    chip: "bg-red-50 text-red-700 border-red-200",
  },
];

/** Los correos que no entraron, y por qué: aquí se ve si el filtro dejó
 *  afuera a un cliente (doc 28 §78). */
export default function CorreosAfuera({ canal }: { readonly canal: number }) {
  const [clase, setClase] = useState<CorreoAfuera["clase"]>("duda");
  const { data, isError } = useQuery({
    queryKey: ["correos-afuera", canal],
    queryFn: () => getCorreosAfuera(canal),
  });
  const de = (c: CorreoAfuera["clase"]) =>
    (data ?? []).filter((x) => x.clase === c);
  return (
    <section
      aria-label="Correos que no entraron"
      className="border-t border-gray-100 pt-4 space-y-2"
    >
      <p className="text-sm font-medium text-gray-900">
        Correos que no entraron
      </p>
      <p className="text-xs text-gray-600">
        De los últimos 7 días. Siguen en el buzón y Bela no los contesta.
      </p>
      <div className="flex flex-wrap gap-1.5">
        {CLASES.map((c) => (
          <button
            key={c.id}
            type="button"
            aria-pressed={clase === c.id}
            onClick={() => setClase(c.id)}
            className={`rounded-full border px-2 py-0.5 text-xs ${c.chip} ${
              clase === c.id ? "font-semibold ring-2 ring-violet-300" : ""
            }`}
          >
            {c.nombre} {data ? de(c.id).length : ""}
          </button>
        ))}
      </div>
      {isError ? (
        <p className="text-xs text-red-700">No se pudo cargar la lista.</p>
      ) : data && !de(clase).length ? (
        <p className="text-xs text-gray-500">Ninguno.</p>
      ) : (
        <ul className="max-h-64 divide-y divide-gray-100 overflow-y-auto rounded-lg border border-gray-200">
          {de(clase).map((x) => (
            <li key={x.id} className="px-3 py-2 text-xs">
              <span className="flex gap-2">
                <span className="flex-1 truncate font-medium text-gray-900">
                  {x.asunto?.trim() || "Sin asunto"}
                </span>
                <span className="whitespace-nowrap text-gray-500 tabular-nums">
                  {cuandoCorto(x.recibido_en)}
                </span>
              </span>
              <span className="block truncate text-gray-600">
                {x.de} · {x.motivo}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
