import { ChevronDown, FileText, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import type {
  CondicionesDeLaReserva,
  PuntoDeCondiciones,
} from "../../../types/companies.types";

/**
 * EL TEXTO DE LA HOJA «CONDICIONES DE LA RESERVA» (Felipe, 16-12-2026;
 * migración 252). Plegado: se abre para leer o corregir. Guarda con el botón
 * de la pantalla, como todo lo demás de la empresa.
 */
const VACIO: PuntoDeCondiciones = { titulo: "", texto: "" };
const CAJA =
  "w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500";

interface Props {
  valor: CondicionesDeLaReserva;
  onChange: (valor: CondicionesDeLaReserva) => void;
}

export default function EditorDeCondiciones({ valor, onChange }: Props) {
  const [abierto, setAbierto] = useState(false);
  const { puntos } = valor;
  const cierre = valor.cierre ?? VACIO;
  const cambiar = (i: number, cambio: Partial<PuntoDeCondiciones>) =>
    onChange({
      ...valor,
      puntos: puntos.map((p, j) => (j === i ? { ...p, ...cambio } : p)),
    });

  return (
    <div className="rounded-lg border border-emerald-200 bg-white">
      <button
        type="button"
        aria-expanded={abierto}
        onClick={() => setAbierto((v) => !v)}
        className="flex w-full items-center gap-2 rounded-lg bg-emerald-50 px-4 py-3 text-left"
      >
        <FileText className="h-4 w-4 shrink-0 text-emerald-700" />
        <span className="flex-1 text-sm font-semibold text-emerald-900">
          Condiciones de la reserva
        </span>
        <span className="text-xs text-emerald-800">
          {puntos.length === 0
            ? "No sale"
            : `${puntos.length} ${puntos.length === 1 ? "punto" : "puntos"}`}
        </span>
        <ChevronDown
          className={`h-4 w-4 text-emerald-700 transition-transform ${abierto ? "rotate-180" : ""}`}
        />
      </button>

      {abierto && (
        <div className="space-y-4 p-4">
          <p className="text-xs text-gray-500">
            Sale como última hoja de cada cotización. Sin puntos, no sale. Lo
            que ya estaba aceptado antes de escribirlas queda sin ellas. Si
            cambias el % de abono, cámbialo también aquí.
          </p>
          {puntos.map((p, i) => (
            <div key={i} className="flex gap-3">
              <span className="mt-1.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-700 text-xs font-bold text-white">
                {i + 1}
              </span>
              <div className="flex-1 space-y-1">
                <input
                  type="text"
                  aria-label={`Título del punto ${i + 1}`}
                  value={p.titulo}
                  maxLength={120}
                  onChange={(e) => cambiar(i, { titulo: e.target.value })}
                  className={`${CAJA} font-semibold`}
                />
                <textarea
                  aria-label={`Texto del punto ${i + 1}`}
                  value={p.texto}
                  maxLength={1500}
                  rows={3}
                  onChange={(e) => cambiar(i, { texto: e.target.value })}
                  className={CAJA}
                />
              </div>
              <button
                type="button"
                aria-label={`Quitar el punto ${i + 1}`}
                title="Quitar"
                onClick={() =>
                  onChange({
                    ...valor,
                    puntos: puntos.filter((_, j) => j !== i),
                  })
                }
                className="mt-1.5 h-6 text-gray-400 hover:text-red-600"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={() =>
              onChange({ ...valor, puntos: [...puntos, { ...VACIO }] })
            }
            className="flex items-center gap-1 text-sm font-medium text-emerald-700 hover:text-emerald-900"
          >
            <Plus className="h-4 w-4" /> Agregar punto
          </button>

          <div className="space-y-1 rounded-md border-l-4 border-amber-400 bg-amber-50 p-3">
            <p className="text-xs font-semibold text-amber-900">
              Recuadro destacado del final
            </p>
            <input
              type="text"
              aria-label="Título del recuadro final"
              value={cierre.titulo}
              maxLength={120}
              onChange={(e) =>
                onChange({
                  ...valor,
                  cierre: { ...cierre, titulo: e.target.value },
                })
              }
              className={`${CAJA} font-semibold`}
            />
            <textarea
              aria-label="Texto del recuadro final"
              value={cierre.texto}
              maxLength={1500}
              rows={4}
              onChange={(e) =>
                onChange({
                  ...valor,
                  cierre: { ...cierre, texto: e.target.value },
                })
              }
              className={CAJA}
            />
          </div>
        </div>
      )}
    </div>
  );
}
