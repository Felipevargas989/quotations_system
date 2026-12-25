import { useState } from "react";
import { Lock } from "lucide-react";
import Interruptor from "../../components/Interruptor";
import Modal from "../../components/Modal";
import { toast } from "../../components/toast/Toast";
import type { UserRole } from "../../constants/permissions";
import {
  canalPrivado,
  type FilaDeCanal,
  type PantallaDePermisos,
  type PersonaDelCanal,
} from "../../services/permisos.service";
import { humanizeApiError } from "../../utils/apiErrors";
import { CANAL } from "../conversaciones/conversaciones";
import { NOMBRE_DEL_CARGO } from "./ultimoCambio";

// QUIÉN VE CADA CANAL (doc 28 §14; Felipe, 22-12-2026: «si quiero que algún
// canal esté privado para alguien (…) lo liberamos solamente para ese
// alguien»). Un interruptor por cargo o, si es privado, las personas.

function VentanaDePrivado({
  canal,
  personas,
  onGuardado,
  onCerrar,
}: {
  readonly canal: FilaDeCanal;
  readonly personas: PersonaDelCanal[];
  readonly onGuardado: (p: PantallaDePermisos) => void;
  readonly onCerrar: () => void;
}) {
  const [elegidas, setElegidas] = useState(
    personas.map((p) => p.id).filter((id) => canal.soloPara?.includes(id)),
  );
  const [guardando, setGuardando] = useState(false);

  const guardar = async (lista: string[] | null) => {
    setGuardando(true);
    try {
      onGuardado(await canalPrivado(canal.id, lista));
      onCerrar();
    } catch (e) {
      toast.error(humanizeApiError(e));
      setGuardando(false);
    }
  };

  return (
    <Modal
      titulo={`¿Quién ve «${canal.nombre}»?`}
      ancho="max-w-md"
      onCerrar={onCerrar}
      pie={
        <div className="flex items-center gap-2 w-full">
          {canal.soloPara && (
            <button
              type="button"
              disabled={guardando}
              onClick={() => guardar(null)}
              className="text-sm text-blue-700 hover:underline disabled:opacity-50"
            >
              Volver a los cargos
            </button>
          )}
          <span className="flex-1" />
          <button
            type="button"
            disabled={guardando || elegidas.length === 0}
            onClick={() => guardar(elegidas)}
            className="px-4 py-1.5 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
          >
            Guardar
          </button>
        </div>
      }
    >
      <div className="p-5">
        <p className="text-sm text-gray-600">
          Solo las personas prendidas verán este canal, sin importar su cargo.
        </p>
        <ul className="mt-3 divide-y divide-gray-100 border border-gray-200 rounded-xl">
          {personas.map((p) => (
            <li key={p.id} className="flex items-center gap-3 px-3 py-2.5">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm text-gray-900">
                  {p.nombre}
                </span>
                <span className="block text-xs text-gray-500">
                  {NOMBRE_DEL_CARGO[p.cargo]}
                </span>
              </span>
              <Interruptor
                prendido={elegidas.includes(p.id)}
                etiqueta={`${canal.nombre} para ${p.nombre}`}
                ocupado={guardando}
                onCambiar={(si) =>
                  setElegidas(
                    si
                      ? [...elegidas, p.id]
                      : elegidas.filter((id) => id !== p.id),
                  )
                }
              />
            </li>
          ))}
        </ul>
      </div>
    </Modal>
  );
}

export default function FilasDeCanales({
  canales,
  personas,
  cargos,
  atienden,
  guardando,
  onCambiar,
  onPrivado,
}: {
  readonly canales: FilaDeCanal[];
  readonly personas: PersonaDelCanal[];
  readonly cargos: UserRole[];
  /** Los cargos con el permiso «Conversaciones» prendido. */
  readonly atienden: UserRole[];
  readonly guardando: string | null;
  readonly onCambiar: (
    canal: number,
    cargo: UserRole,
    prendido: boolean,
  ) => void;
  readonly onPrivado: (p: PantallaDePermisos) => void;
}) {
  const [abierto, setAbierto] = useState<FilaDeCanal | null>(null);
  if (canales.length === 0) return null;

  const quienes = (ids: string[]) =>
    personas
      .filter((p) => ids.includes(p.id))
      .map((p) => p.nombre)
      .join(", ") || "nadie del equipo actual";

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
              {canal.editable && (
                <button
                  type="button"
                  onClick={() => setAbierto(canal)}
                  aria-label={`Elegir quién ve ${canal.nombre}`}
                  className="text-xs text-blue-700 hover:underline whitespace-nowrap"
                >
                  {canal.soloPara ? "Cambiar" : "Hacer privado"}
                </button>
              )}
            </span>
          </td>
          {canal.soloPara ? (
            <td colSpan={cargos.length} className="px-4 py-3 text-center">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800">
                <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
                Privado: {quienes(canal.soloPara)}
              </span>
            </td>
          ) : (
            cargos.map((c) => (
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
            ))
          )}
        </tr>
      ))}
      {abierto && (
        <tr>
          <td colSpan={cargos.length + 1}>
            <VentanaDePrivado
              canal={abierto}
              personas={personas}
              onGuardado={onPrivado}
              onCerrar={() => setAbierto(null)}
            />
          </td>
        </tr>
      )}
    </>
  );
}
