import type { ReactNode } from "react";
import Interruptor from "../../components/Interruptor";
import type { UserRole } from "../../constants/permissions";
import type { FilaDeCanal } from "../../services/permisos.service";
import { CANAL } from "../conversaciones/conversaciones";
import { NOMBRE_DEL_CARGO } from "./ultimoCambio";

// QUIÉN VE CADA CANAL (doc 28 §14 y §61): un interruptor por cargo, igual
// para todos los canales. Arriba, el permiso de configurarlos.

export default function FilasDeCanales({
  canales,
  cargos,
  atienden,
  guardando,
  onCambiar,
  children,
}: {
  readonly canales: FilaDeCanal[];
  readonly cargos: UserRole[];
  /** Los cargos con el permiso «Conversaciones» prendido. */
  readonly atienden: UserRole[];
  readonly guardando: string | null;
  readonly onCambiar: (
    canal: number,
    cargo: UserRole,
    prendido: boolean,
  ) => void;
  /** Las filas de los permisos que son de los canales. */
  readonly children?: ReactNode;
}) {
  return (
    <>
      <tr className="bg-gray-50">
        <td className="px-4 py-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
          Canales de Conversaciones
        </td>
        {cargos.map((c) => (
          <td
            key={c}
            className="px-4 py-2 text-center text-xs font-semibold text-gray-500"
          >
            {NOMBRE_DEL_CARGO[c]}
          </td>
        ))}
      </tr>
      {children}
      {canales.map((canal) => (
        <tr key={canal.id} className="border-t border-gray-100">
          <td className="px-4 py-3 text-gray-900">
            <span className="block break-words">{canal.nombre}</span>
            <span className="mt-1 flex items-center gap-2">
              <span
                className={`text-[11px] px-1.5 rounded-full border whitespace-nowrap ${CANAL[canal.tipo].chip}`}
              >
                {CANAL[canal.tipo].nombre}
              </span>
              {canal.sinAbrir && (
                <span className="text-xs text-amber-800 whitespace-nowrap">
                  Nuevo, sin abrir
                </span>
              )}
            </span>
          </td>
          {cargos.map((c) => (
            <td key={c} className="px-4 py-3 text-center">
              <Interruptor
                prendido={atienden.includes(c) && canal.celdas[c].prendido}
                candado={!canal.editable || !atienden.includes(c)}
                motivo={
                  !atienden.includes(c)
                    ? "Este cargo no tiene «Conversaciones»"
                    : canal.editable
                      ? undefined
                      : "Lo decide el súper administrador"
                }
                etiqueta={`${canal.nombre} de ${NOMBRE_DEL_CARGO[c]}`}
                ocupado={guardando === `canal:${canal.id}:${c}`}
                onCambiar={(si) => onCambiar(canal.id, c, si)}
              />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}
