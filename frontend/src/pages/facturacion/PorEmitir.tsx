import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "../../components/toast/Toast";
import { marcaDelAmbiente } from "../../constants/facturacion";
import {
  aprobarSolicitud,
  getSolicitudes,
  type Solicitud,
} from "../../services/solicitudes.service";
import { humanizeApiError } from "../../utils/apiErrors";
import type { PestanaDeOrigen } from "./origenDeLaLista";
import { LLAVE_SOLICITUDES, clp, horaDe, nombreDelTipo } from "./solicitudes";

const OTRO_LADO = { cabanas: "Recepción", recepcion: "Cabañas" } as const;

/** Lo vendido en una línea: «2 × Ticket diario · 1 × Tinaja». */
const loVendido = (s: Solicitud) =>
  s.lineas.map((l) => `${l.cantidad} × ${l.descripcion}`).join(" · ");

/**
 * «POR EMITIR» (doc 19 §9.70): arriba de cada pestaña, las solicitudes de
 * recepción que esperan, de su origen (por sus productos; la que mezcla va
 * donde su primer ítem, con un chip). «Emitir» corre la emisión de
 * siempre y el documento pasa a la lista. Rechazar sigue en «Solicitudes».
 * Solo con el permiso «Aprobar y emitir solicitudes»; sin nada, no se ve.
 */
export default function PorEmitir({
  pestana,
}: {
  readonly pestana: PestanaDeOrigen;
}) {
  const queryClient = useQueryClient();
  const consulta = useQuery({
    queryKey: LLAVE_SOLICITUDES,
    queryFn: getSolicitudes,
    refetchInterval: 30_000,
  });
  const [ocupada, setOcupada] = useState<number | null>(null);

  const deAqui = (consulta.data?.solicitudes ?? []).filter(
    (s) =>
      (s.estado === "pendiente" || s.estado === "emitiendo") &&
      (pestana === "todo" || s.origen === pestana),
  );
  if (!deAqui.length) return null;

  const emitir = async (s: Solicitud) => {
    setOcupada(s.id);
    try {
      const r = await aprobarSolicitud(s.id);
      if (r.aviso) toast.warn(r.aviso, { sticky: true });
      else
        toast.success(
          `${nombreDelTipo(r.documento.tipo)} N° ${r.documento.folio} emitida${marcaDelAmbiente(r.documento.ambiente)}.`,
        );
    } catch (e) {
      toast.error(humanizeApiError(e, "No se pudo emitir la solicitud."));
    } finally {
      setOcupada(null);
      void queryClient.invalidateQueries({ queryKey: LLAVE_SOLICITUDES });
      void queryClient.invalidateQueries({
        queryKey: ["facturacion", "lista"],
      });
    }
  };

  return (
    <section
      aria-label="Por emitir"
      className="rounded-lg border border-amber-200 bg-amber-50/60 p-3"
    >
      <h3 className="mb-2 text-sm font-semibold text-amber-900">
        Por emitir <span className="font-normal">({deAqui.length})</span>
      </h3>
      <ul className="divide-y divide-amber-100">
        {deAqui.map((s) => (
          <li key={s.id} className="flex items-center gap-3 py-1.5 text-sm">
            <span className="w-14 shrink-0 whitespace-nowrap text-xs text-gray-500">
              {horaDe(s.created_at)}
            </span>
            <span className="min-w-0 flex-1">
              <span className="font-semibold text-gray-900">
                {nombreDelTipo(s.tipo)}
              </span>
              {s.para && <span className="text-gray-600"> · {s.para}</span>}
              {s.mezcla && s.origen && (
                <span
                  className="ml-1.5 rounded-full border border-amber-300 bg-white px-1.5 text-[10px] font-semibold text-amber-800"
                  title="Trae productos de las dos pestañas: va donde su primer ítem"
                >
                  También {OTRO_LADO[s.origen]}
                </span>
              )}
              <span
                className="block truncate text-xs text-gray-500"
                title={loVendido(s)}
              >
                {loVendido(s)} · {s.solicitada_por_nombre}
              </span>
            </span>
            <span className="whitespace-nowrap font-semibold text-gray-900">
              {clp(s.total)}
            </span>
            <button
              type="button"
              disabled={ocupada != null || s.estado === "emitiendo"}
              onClick={() => void emitir(s)}
              className="whitespace-nowrap rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {ocupada === s.id || s.estado === "emitiendo"
                ? "Emitiendo…"
                : "Emitir"}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
