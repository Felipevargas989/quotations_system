import type { ReactNode } from "react";
import { Search } from "lucide-react";

// LA MISMA CAJA PARA LO PENDIENTE (Felipe, 09-12-2026: *"que tengan los dos
// el buscador, que tengan los dos la misma caja, la misma estructura,
// porque si no se ve raro que sean todos distintos"*). Por facturar,
// Por boletear y Por aprobar se dibujan igual dentro de su franja: arriba
// el buscador con la acción de la lista a su derecha, y debajo la tabla en
// un solo marco, con la misma cabecera gris. Un aviso pasajero (BelIA
// leyendo) va en la misma línea del buscador: no empuja las filas.

/** La cabecera y los bordes de las tres tablas, iguales. */
export const CLASE_TABLA =
  "w-full text-sm [&_thead]:bg-gray-50 [&_th]:whitespace-nowrap [&_th]:py-2 [&_th]:text-xs [&_th]:font-semibold [&_th]:text-gray-600 [&_th:first-child]:pl-3 [&_td:first-child]:pl-3 [&_th:last-child]:pr-3 [&_td:last-child]:pr-3";

export default function CajaDePendientes({
  buscar,
  onBuscar,
  placeholder,
  accion,
  aviso,
  vacio,
  children,
}: {
  readonly buscar: string;
  readonly onBuscar: (texto: string) => void;
  readonly placeholder: string;
  /** El botón de la lista («Facturar seleccionados»), a la derecha. */
  readonly accion?: ReactNode;
  /** Un aviso corto en la línea del buscador. */
  readonly aviso?: ReactNode;
  /** Con texto, la caja dice eso en vez de la tabla. */
  readonly vacio?: string | null;
  readonly children?: ReactNode;
}) {
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative block min-w-[14rem] flex-1">
          <span className="sr-only">Buscar</span>
          <Search
            size={14}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
          />
          <input
            type="search"
            value={buscar}
            placeholder={placeholder}
            autoComplete="off"
            onChange={(ev) => onBuscar(ev.target.value)}
            className="w-full rounded-lg border border-gray-300 py-2 pl-8 pr-3 text-sm focus:border-transparent focus:ring-2 focus:ring-blue-500"
          />
        </label>
        {aviso}
        {accion}
      </div>
      {vacio ? (
        <p className="rounded-lg border border-gray-200 bg-white px-4 py-6 text-center text-sm text-gray-500">
          {vacio}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
          {children}
        </div>
      )}
    </div>
  );
}
