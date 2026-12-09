import SelectWithSearch from "../../components/selects/SelectWithSearch";
import { type Filtros, fechasDelAtajo } from "./filtrosDeLaLista";
import { ATAJOS, type Atajo } from "./rangoDeFechas";

const casilla =
  "rounded-lg border border-gray-300 px-3 py-1.5 text-sm focus:border-transparent focus:ring-2 focus:ring-blue-500";

/** §9.69 (09-12): las fechas de la lista, con atajos («Este mes», «Mes
 *  pasado», «Últimos 3 meses», «Temporada», «Este año») o «Elegir fechas».
 *  Escribir una fecha pasa a «Elegir fechas». La página lo recuerda. */
export default function FechasDeLaLista({
  f,
  poner,
}: {
  readonly f: Filtros;
  readonly poner: (cambios: Partial<Filtros>) => void;
}) {
  return (
    <>
      <div className="w-52">
        <span className="sr-only">Fechas</span>
        <SelectWithSearch
          options={ATAJOS}
          value={f.atajo}
          onChange={(v) => {
            const atajo = (v || "mes") as Atajo;
            poner({
              atajo,
              ...(atajo === "elegir" ? {} : fechasDelAtajo(atajo)),
            });
          }}
          tamano="sm"
          sinLimpiar
          mostrarConteo={false}
        />
      </div>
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
    </>
  );
}
