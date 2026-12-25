import { ChevronDown, ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import type { UserRole } from "../../constants/permissions";
import { NOMBRE_DEL_CARGO } from "./ultimoCambio";

// UNA SECCIÓN DE PERMISOS POR CARGO, plegable (doc 22 §15). Cerrada dice
// cuántos tiene prendidos cada cargo; abierta, repite el cargo de cada
// columna ("no veo cual es cual").

export default function SeccionDePermisos({
  nombre,
  nota,
  cargos,
  prendidos,
  total,
  abierta,
  onAbrir,
  children,
}: {
  readonly nombre: string;
  readonly nota?: string;
  readonly cargos: UserRole[];
  readonly prendidos: (cargo: UserRole) => number;
  readonly total: number;
  readonly abierta: boolean;
  readonly onAbrir: () => void;
  readonly children: ReactNode;
}) {
  const Flecha = abierta ? ChevronDown : ChevronRight;
  return (
    <>
      <tr className="border-t border-gray-200 bg-gray-50">
        <td className="p-0">
          <button
            type="button"
            aria-expanded={abierta}
            onClick={onAbrir}
            className="flex w-full items-start gap-2 px-4 py-3 text-left hover:bg-gray-100"
          >
            <Flecha
              className="mt-0.5 h-4 w-4 shrink-0 text-gray-500"
              aria-hidden
            />
            <span>
              <span className="font-semibold text-gray-900">{nombre}</span>
              {abierta && nota && (
                <span className="block text-xs text-gray-500">{nota}</span>
              )}
            </span>
          </button>
        </td>
        {cargos.map((c) => {
          const n = prendidos(c);
          return (
            <td
              key={c}
              className={`px-4 py-3 text-center text-xs font-medium whitespace-nowrap ${
                abierta
                  ? "text-gray-500"
                  : n > 0
                    ? "text-blue-700"
                    : "text-gray-400"
              }`}
            >
              {abierta ? NOMBRE_DEL_CARGO[c] : `${n} de ${total}`}
            </td>
          );
        })}
      </tr>
      {abierta && children}
    </>
  );
}
