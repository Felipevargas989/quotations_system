import type { Filtros } from "./filtrosDeLaLista";

const casilla =
  "rounded-lg border border-gray-300 px-3 py-1.5 text-sm focus:border-transparent focus:ring-2 focus:ring-blue-500";

/** §9.69 (09-12): las fechas de la lista, «desde – hasta». La página las
 *  recuerda por usuario; sin nada guardado, el mes en curso. Los atajos
 *  salieron el mismo día (Felipe: *"se agrandó mucho"*). */
export default function FechasDeLaLista({
  f,
  poner,
}: {
  readonly f: Filtros;
  readonly poner: (cambios: Partial<Filtros>) => void;
}) {
  return (
    <div className="flex items-center gap-1.5 text-sm text-gray-500">
      <label>
        <span className="sr-only">Desde</span>
        <input
          type="date"
          value={f.desde}
          onChange={(e) => poner({ atajo: "elegir", desde: e.target.value })}
          className={casilla}
        />
      </label>
      a
      <label>
        <span className="sr-only">Hasta</span>
        <input
          type="date"
          value={f.hasta}
          onChange={(e) => poner({ atajo: "elegir", hasta: e.target.value })}
          className={casilla}
        />
      </label>
    </div>
  );
}
