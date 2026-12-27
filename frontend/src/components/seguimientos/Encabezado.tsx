import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import type { FilaDeSeguimiento } from "../../services/revisarSeguimientos.service";

/** «N° 517 · Andrea Cabrera», y a la derecha lo de cada grupo. */
export default function Encabezado({
  fila,
  antes,
  children,
}: {
  readonly fila: FilaDeSeguimiento;
  readonly antes?: ReactNode;
  readonly children?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {antes}
      <Link
        to={`/negocio/${fila.id}`}
        target="_blank"
        className="min-w-0 flex-1 truncate text-sm font-semibold text-gray-900 hover:underline"
      >
        N° {fila.quotation_number} · {fila.cliente}
      </Link>
      {children}
    </div>
  );
}
