import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { MedioDePago } from "../../constants/facturacion";
import {
  getPagosDeEventos,
  type PagoDeEvento,
} from "../../services/caja.service";
import { humanizeApiError } from "../../utils/apiErrors";
import BotonesDelMedio from "./BotonesDelMedio";

// TRAER EL PAGO DE UN EVENTO A LA CAJA (doc 19 §9.86). Los pagos ya
// registrados en Eventia con fecha de esos días y que no están en ninguna
// caja: se elige uno, sin volver a escribir el monto. «Tarjeta» no dice si
// fue débito o crédito: eso se pregunta.

const clp = (n: number) => `$${Math.round(n).toLocaleString("es-CL")}`;

export default function TraerPagoDeEvento({
  cierreId,
  medioDelGrupo,
  guardando,
  onTraer,
  onCancelar,
}: {
  readonly cierreId: number;
  /** §9.90: el medio que se está revisando. Resuelve «Tarjeta», que no dice
   *  si fue débito o crédito. */
  readonly medioDelGrupo: MedioDePago;
  readonly guardando: boolean;
  readonly onTraer: (d: { pago_grupo: string; medio: MedioDePago }) => void;
  readonly onCancelar: () => void;
}) {
  const pagos = useQuery({
    queryKey: ["caja", "pagos-de-eventos", cierreId],
    queryFn: () => getPagosDeEventos(cierreId),
    // Siempre lo último: alguien pudo registrar un pago recién.
    staleTime: 0,
    gcTime: 0,
  });
  const [elegido, setElegido] = useState<PagoDeEvento | null>(null);
  const [medio, setMedio] = useState<MedioDePago | null>(null);

  return (
    <div className="space-y-3">
      <p className="text-sm font-semibold text-gray-800">
        ¿Qué pago entró por esta caja?
      </p>
      {pagos.isPending ? (
        <p className="text-xs text-gray-400">Buscando los pagos…</p>
      ) : pagos.isError ? (
        <p className="text-xs text-red-700">
          {humanizeApiError(pagos.error, "No se pudieron leer los pagos.")}
        </p>
      ) : pagos.data.length === 0 ? (
        <p className="text-xs text-gray-500">
          No hay pagos de eventos de ese día sin poner en una caja.
        </p>
      ) : (
        <ul className="divide-y divide-gray-100 text-sm">
          {pagos.data.map((p) => {
            const suyo = elegido?.pago_grupo === p.pago_grupo;
            return (
              <li key={p.pago_grupo} className="py-1">
                <button
                  type="button"
                  aria-pressed={suyo}
                  onClick={() => {
                    setElegido(p);
                    setMedio(
                      p.medio ??
                        (medioDelGrupo === "debito" ||
                        medioDelGrupo === "credito"
                          ? medioDelGrupo
                          : null),
                    );
                  }}
                  className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left ${
                    suyo ? "bg-blue-50" : "hover:bg-gray-50"
                  }`}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">
                      {p.numero ?? "—"} · {p.cliente ?? "Sin cliente"}
                    </span>
                    <span className="block text-xs text-gray-500">
                      {p.medio_en_eventia ?? "Sin medio"}
                    </span>
                  </span>
                  <span className="whitespace-nowrap font-medium text-green-700">
                    +{clp(p.monto)}
                  </span>
                </button>
                {suyo && (
                  <div className="px-2 py-2">
                    <BotonesDelMedio valor={medio} onElegir={setMedio} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <div className="flex gap-2">
        <button
          type="button"
          disabled={!elegido || !medio || guardando}
          onClick={() =>
            elegido &&
            medio &&
            onTraer({ pago_grupo: elegido.pago_grupo, medio })
          }
          className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
        >
          Traer a la caja
        </button>
        <button
          type="button"
          onClick={onCancelar}
          className="px-2 py-2 text-sm text-gray-600 hover:underline"
        >
          Cancelar
        </button>
      </div>
    </div>
  );
}
