import type { ReactNode } from "react";
import {
  LINEA_DE_SECCION,
  PESTANA_DE_SECCION,
  type ColorDeSeccion,
} from "./coloresDeSeccion";

// EL TÍTULO DE UNA SECCIÓN: una pestaña de color fuerte con letra blanca y
// una línea fina del mismo color (Felipe, 09-11-2026, la opción 2 de la
// maqueta: así una sección no se confunde con la franja pastel de un
// evento). Lo usa la sábana de Planificación (Eventos, Personal de planta,
// Personal Staff). Ver coloresDeSeccion.ts.

export default function TituloDeSeccion({
  titulo,
  color,
  accion,
}: {
  readonly titulo: string;
  readonly color: ColorDeSeccion;
  /** Un control chico pegado a la pestaña (ej: "+ cargo"). */
  readonly accion?: ReactNode;
}) {
  return (
    <div
      className={`flex items-end gap-2 border-b-2 ${LINEA_DE_SECCION[color]}`}
    >
      <span
        className={`rounded-t-md px-3 py-1 text-sm font-semibold text-white ${PESTANA_DE_SECCION[color]}`}
      >
        {titulo}
      </span>
      {accion && <span className="self-center">{accion}</span>}
    </div>
  );
}
