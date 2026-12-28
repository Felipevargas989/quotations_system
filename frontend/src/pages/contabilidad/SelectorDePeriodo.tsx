import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import MenuDeAcciones from "../../components/MenuDeAcciones";
import SelectorDeFiltro from "../../components/selects/SelectorDeFiltro";
import { rotuloDeMes } from "./mesesYMontos";
import {
  correr,
  lugaresDe,
  nombreDelPeriodo,
  periodosDeSiempre,
  rotuloDeRango,
  type Periodo,
  type VerPor,
} from "./periodos";

// EL PERÍODO DE CONTABILIDAD (doc 29 §3.3). Felipe, 28-12-2026: "no me
// convence el botón que diga solo 2026 porque debería decir este año". Un solo
// control con sus flechas y, aparte, cómo se agrupan los meses.

const VER_POR: readonly { id: VerPor; nombre: string }[] = [
  { id: "mes", nombre: "Mes" },
  { id: "trimestre", nombre: "Trimestre" },
  { id: "anio", nombre: "Año" },
];

export default function SelectorDePeriodo({
  meses,
  hoy,
  periodo,
  onPeriodo,
  verPor,
  onVerPor,
}: {
  readonly meses: readonly string[];
  /** El mes en curso: de ahí se cuentan «este año» y los próximos meses. */
  readonly hoy: string;
  readonly periodo: Periodo;
  readonly onPeriodo: (p: Periodo) => void;
  readonly verPor: VerPor;
  readonly onVerPor: (v: VerPor) => void;
}) {
  // Lo que de verdad se ve: el año 2027 puede llegar solo hasta mayo.
  const visto = (p: Periodo): Periodo => {
    const lugares = lugaresDe(meses, p);
    return {
      desde: meses[lugares[0]],
      hasta: meses[lugares[lugares.length - 1]],
    };
  };
  const { desde, hasta } = visto(periodo);
  const opciones = meses.map((m) => ({ valor: m, nombre: rotuloDeMes(m) }));

  const flecha = (paso: 1 | -1) => {
    const otro = correr(meses, periodo, paso);
    const Icono = paso === 1 ? ChevronRight : ChevronLeft;
    return (
      <button
        type="button"
        disabled={!otro}
        aria-label={paso === 1 ? "Período siguiente" : "Período anterior"}
        onClick={() => otro && onPeriodo(otro)}
        className="flex h-14 w-11 shrink-0 items-center justify-center rounded-lg border border-gray-300 bg-white text-gray-700 hover:bg-gray-50 disabled:opacity-40"
      >
        <Icono size={20} />
      </button>
    );
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-1">
        {flecha(-1)}
        <MenuDeAcciones
          grande
          etiqueta={`Período: ${nombreDelPeriodo(periodo, hoy)}, ${rotuloDeRango(desde, hasta)}`}
          boton={
            <>
              <span className="min-w-0 text-left sm:min-w-48">
                <span className="block truncate text-base font-semibold leading-6 text-gray-900">
                  {nombreDelPeriodo(periodo, hoy)}
                </span>
                <span className="block text-xs font-normal text-gray-600">
                  {rotuloDeRango(desde, hasta)}
                </span>
              </span>
              <ChevronDown size={18} className="ml-auto shrink-0" />
            </>
          }
          acciones={periodosDeSiempre(hoy).map((p) => {
            const v = visto(p);
            return {
              texto: p.nombre,
              detalle: rotuloDeRango(v.desde, v.hasta),
              actual: p.desde === periodo.desde && p.hasta === periodo.hasta,
              alElegir: () => onPeriodo({ desde: p.desde, hasta: p.hasta }),
            };
          })}
          pie={() => (
            <div className="mt-1 border-t border-gray-200 px-3 pb-2 pt-3">
              <p className="mb-2 text-sm font-medium text-gray-700">
                Elegir meses
              </p>
              <div className="grid grid-cols-2 gap-2">
                <SelectorDeFiltro
                  titulo="Desde"
                  opciones={opciones.filter((o) => o.valor <= hasta)}
                  valor={desde}
                  sinFiltrar={desde}
                  onElegir={(m) => onPeriodo({ desde: m, hasta })}
                />
                <SelectorDeFiltro
                  titulo="Hasta"
                  opciones={opciones.filter((o) => o.valor >= desde)}
                  valor={hasta}
                  sinFiltrar={hasta}
                  haciaLaIzquierda
                  onElegir={(m) => onPeriodo({ desde, hasta: m })}
                />
              </div>
            </div>
          )}
        />
        {flecha(1)}
      </div>
      <div
        role="group"
        aria-label="Ver por"
        className="flex items-center gap-1 rounded-lg border border-gray-300 bg-white p-1"
      >
        <span className="px-2 text-sm text-gray-600">Ver por</span>
        {VER_POR.map((v) => (
          <button
            key={v.id}
            type="button"
            aria-pressed={verPor === v.id}
            onClick={() => onVerPor(v.id)}
            className={`h-11 whitespace-nowrap rounded-md px-3 text-base font-medium sm:px-4 ${
              verPor === v.id
                ? "bg-blue-600 text-white"
                : "text-gray-700 hover:bg-gray-100"
            }`}
          >
            {v.nombre}
          </button>
        ))}
      </div>
    </div>
  );
}
