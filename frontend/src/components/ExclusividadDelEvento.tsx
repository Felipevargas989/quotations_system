import { useState } from "react";
import { updateQuotation } from "../services/quotations.service";
import { humanizeApiError } from "../utils/apiErrors";
import ConfirmInline from "./ConfirmInline";
import Interruptor from "./Interruptor";
import { toast } from "./toast/Toast";

// EL RECINTO ES SOLO DE ESTE EVENTO (doc 28 §82, migración 282). Se prende
// aunque vaya incluida sin costo: no toca los servicios ni el total. Con el
// evento aceptado, esos días Bela no ofrece venir por el día.
//
// Con otro evento aceptado esos días el motor no la deja prender; si es una
// estadía, pregunta si pueden hacerse juntos.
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
  /** Quién está alojado esos días, mientras se espera la respuesta. */
  const [alojados, setAlojados] = useState<string | null>(null);
  const delServicio = enLosServicios(items);
  const prendido = delServicio || exclusividad;

  const cambiar = async (nueva: boolean, conEstadias = false) => {
    setGuardando(true);
    try {
      const { error } = await updateQuotation(
        {
          exclusividad: nueva,
          ...(conEstadias ? { exclusividad_con_estadias: true } : {}),
        } as never,
        quotationId,
      );
      if (error) throw new Error(error.message);
      toast.success(
        nueva
          ? "Con exclusividad: con el evento aceptado, esos días Bela no ofrece venir por el día."
          : "Sin exclusividad: esos días se atiende público.",
      );
      setAlojados(null);
      onGuardada();
    } catch (error) {
      const mensaje = humanizeApiError(error, "No se pudo guardar.");
      const codigo = (error as { response?: { data?: { codigo?: string } } })
        ?.response?.data?.codigo;
      if (codigo === "HAY_ESTADIAS") setAlojados(mensaje);
      else toast.error(mensaje);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <>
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
      {alojados && (
        <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-2 py-1.5 text-xs text-amber-900">
          <p className="mb-1">{alojados}</p>
          <ConfirmInline
            question="¿Pueden hacerse juntos?"
            yesLabel="Sí"
            tono="normal"
            busy={guardando}
            onYes={() => void cambiar(true, true)}
            onNo={() => setAlojados(null)}
          />
        </div>
      )}
    </>
  );
}
