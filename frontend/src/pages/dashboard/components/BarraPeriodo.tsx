import { Clock } from "lucide-react";

// LA BARRA DEL PERÍODO (rediseño 23-07; en su archivo el 05-12-2026).
// Chips + fechas desde/hasta; editar una fecha activa el modo
// personalizado (pintado azul) y la × vuelve al preset. Vive aparte
// porque la dibujan la página y su esqueleto de primera carga: así la
// barra está en su lugar desde el primer cuadro y lo de abajo no salta
// cuando llegan los números (05-12-2026).

export type TimeRangeOption = {
  label: string;
  value: string;
  getDateRange: () => { start_date: string; end_date: string };
};

type Rango = { start: string; end: string };

interface Props {
  opciones: TimeRangeOption[];
  seleccion: string;
  customRange: Rango | null;
  setCustomRange: (r: Rango | null) => void;
  alElegir: (value: string) => void;
  /** El rango vigente (preset o personalizado), para las fechas. */
  rango: { start_date: string; end_date: string };
}

export default function BarraPeriodo({
  opciones,
  seleccion,
  customRange,
  setCustomRange,
  alElegir,
  rango,
}: Props) {
  return (
    <div className="bg-white px-4 py-2.5 rounded-lg shadow flex flex-wrap items-center gap-2">
      <span className="flex items-center gap-1.5 text-sm font-semibold text-gray-700 mr-1">
        <Clock className="h-4 w-4 text-blue-600" />
        Período:
      </span>
      {opciones.map((option) => (
        <button
          key={option.value}
          onClick={() => alElegir(option.value)}
          className={`px-2.5 py-1 text-xs font-semibold rounded-full border transition-colors ${
            !customRange && seleccion === option.value
              ? "bg-blue-600 text-white border-blue-600"
              : "bg-white text-gray-600 border-gray-300 hover:bg-gray-50"
          }`}
        >
          {option.label}
        </button>
      ))}
      <span className="mx-1 h-5 border-l border-gray-200 hidden sm:block" />
      <div
        className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs ${
          customRange
            ? "border-blue-500 bg-blue-50 text-blue-900"
            : "border-gray-200 text-gray-500"
        }`}
      >
        <span className="font-medium">desde</span>
        <input
          type="date"
          value={customRange?.start || rango.start_date}
          onChange={(e) =>
            setCustomRange({
              start: e.target.value,
              end: customRange?.end || rango.end_date,
            })
          }
          className="bg-transparent border-0 p-0 text-xs focus:ring-0 w-[110px]"
        />
        <span className="font-medium">hasta</span>
        <input
          type="date"
          value={customRange?.end || rango.end_date}
          onChange={(e) =>
            setCustomRange({
              start: customRange?.start || rango.start_date,
              end: e.target.value,
            })
          }
          className="bg-transparent border-0 p-0 text-xs focus:ring-0 w-[110px]"
        />
        {customRange && (
          <button
            onClick={() => setCustomRange(null)}
            className="ml-0.5 text-blue-700 hover:text-blue-900 font-bold"
            title="Volver a los presets"
          >
            ×
          </button>
        )}
      </div>
    </div>
  );
}
