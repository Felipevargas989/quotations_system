import { useState } from "react";
import { updateQuotation } from "../services/quotations.service";
import { humanizeApiError } from "../utils/apiErrors";
import Interruptor from "./Interruptor";
import { toast } from "./toast/Toast";

// EL RECINTO ES SOLO DE ESTE EVENTO (doc 28 §82, migración 282). Se prende
// aunque vaya incluida sin costo: no toca los servicios ni el total. Con el
// evento aceptado, esos días Bela no ofrece venir por el día.
//
// Si la exclusividad ya viene entre los servicios, está prendida con candado:
// la misma regla del motor (`esExclusiva`, `quotations/choques/choques.ts`).
const enLosServicios = (items: unknown) =>
  /exclusividad/i.test(JSON.stringify(items ?? ""));

export default function ExclusividadDelEvento({
  quotationId,
  exclusividad,
  items,
  puedeEditar,
  onGuardada,
}: {
  readonly quotationId: string;
  readonly exclusividad: boolean;
  readonly items?: unknown;
  readonly puedeEditar: boolean;
  readonly onGuardada: () => void;
}) {
  const [guardando, setGuardando] = useState(false);
  const delServicio = enLosServicios(items);
  const prendido = delServicio || exclusividad;

  const cambiar = async (nueva: boolean) => {
    setGuardando(true);
    try {
      const { error } = await updateQuotation(
        { exclusividad: nueva } as never,
        quotationId,
      );
      if (error) throw new Error(error.message);
      toast.success(
        nueva
          ? "Con exclusividad: con el evento aceptado, esos días Bela no ofrece venir por el día."
          : "Sin exclusividad: esos días se atiende público.",
      );
      onGuardada();
    } catch (error) {
      toast.error(humanizeApiError(error, "No se pudo guardar."));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="mt-1 flex items-center justify-between gap-2">
      <span
        className={`text-xs ${prendido ? "font-semibold text-blue-700" : "text-gray-500"}`}
      >
        Exclusividad
      </span>
      <Interruptor
        prendido={prendido}
        onCambiar={(v) => void cambiar(v)}
        etiqueta="Exclusividad del recinto"
        candado={delServicio || !puedeEditar}
        motivo={
          delServicio
            ? "Viene entre los servicios: se quita ahí"
            : "El recinto es solo de este evento: cerrado al público"
        }
        ocupado={guardando}
      />
    </div>
  );
}
