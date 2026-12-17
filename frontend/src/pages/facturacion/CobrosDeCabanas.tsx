import { useState } from "react";
import type { CobroDeCabana } from "../../services/cobros.service";
import { CLASE_TABLA } from "./CajaDePendientes";
import { diaMes } from "./rotuloDeCabana";
import { useCobros } from "./cobros";
import QuienCobraCadaCanal from "./QuienCobraCadaCanal";
import { clp } from "./solicitudes";
import { CELDA, DosLineas } from "./TablaDePendientes";
import VentanaDelPago from "./VentanaDelPago";

// LOS COBROS DE CABAÑAS (doc 26 §7; Felipe, 16-12-2026). Las que llegan hoy
// y las que siguen sin cobro: de dónde viene cada una y UN botón,
// «Registrar pago», que abre la ventana. Lo registrado entra a la caja
// abierta; la boleta, como siempre, no suma plata.

/** El estado, en una palabra; resuelta, el chip abre la ventana. */
const CHIP = {
  pagada: { texto: "Pagada", clase: "bg-emerald-100 text-emerald-800" },
  ya_pagada: { texto: "Pagada", clase: "bg-emerald-100 text-emerald-800" },
  canal: { texto: "Canal", clase: "bg-violet-100 text-violet-800" },
} as const;

const detalleDe = (c: CobroDeCabana) => {
  if (c.estado === "parcial") return `falta ${clp(c.falta ?? 0)}`;
  // Lo que cobró el canal o se pagó antes no entró a la caja.
  if (c.estado === "pagada")
    return c.pagado_antes > 0
      ? `${clp(c.registrado)} en la caja`
      : "en la caja";
  if (c.estado === "ya_pagada" && c.aparte)
    return `compró aquí ${clp(c.aparte)}`;
  if (c.estado === "ya_pagada") return "no pasa por la caja";
  if (c.quien === "canal" && c.estado === "pendiente")
    return `extras · ${c.canal_nombre} cobró ${clp(c.pagado_antes)}`;
  if (c.pagado_antes > 0 && c.falta != null)
    return `total ${clp(c.total)} · pagó ${clp(c.pagado_antes)}`;
  return null;
};

const montoDe = (c: CobroDeCabana) =>
  c.falta == null
    ? `${c.moneda} ${c.total.toLocaleString("es-CL")}`
    : clp(
        c.estado === "pendiente" || c.estado === "parcial" ? c.falta : c.total,
      );

export default function CobrosDeCabanas({
  puedeConfigurar,
}: {
  /** Quien revisa los cierres dice quién cobra cada canal. */
  readonly puedeConfigurar: boolean;
}) {
  const q = useCobros();
  const [abierta, setAbierta] = useState<string | null>(null);
  const [canales, setCanales] = useState(false);
  if (!q.data?.usa_aloha) return null;
  const { reservas } = q.data;
  const cobro = reservas.find((r) => r.reserva_id === abierta);
  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-gray-500">
          Cobros de cabañas
        </h2>
        {puedeConfigurar && (
          <button
            type="button"
            onClick={() => setCanales(true)}
            className="text-xs font-semibold text-blue-700 hover:underline"
          >
            Quién cobra cada canal
          </button>
        )}
      </div>
      {reservas.length === 0 ? (
        <p className="rounded-lg border border-gray-200 bg-white px-4 py-3 text-sm text-gray-500">
          Hoy no llegan cabañas ni quedan cobros pendientes.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
          <table className={`${CLASE_TABLA} min-w-[46rem]`}>
            <thead>
              <tr className="text-left">
                <th className="px-2">Estadía</th>
                <th className="px-2">Cabaña</th>
                <th className="px-2">Huésped</th>
                <th className="px-2">Desde</th>
                <th className="px-2 text-right">Monto</th>
                <th className="px-2 text-right">Cobro</th>
              </tr>
            </thead>
            <tbody>
              {reservas.map((c) => {
                const chip =
                  c.estado === "pendiente" || c.estado === "parcial"
                    ? null
                    : CHIP[c.estado];
                return (
                  <tr key={c.reserva_id} className="border-t border-gray-100">
                    <td className={`${CELDA} whitespace-nowrap`}>
                      <DosLineas
                        arriba={`${diaMes(c.llegada)} al ${diaMes(c.salida)}`}
                        abajo={c.llego ? "Check-in" : "Por llegar"}
                      />
                    </td>
                    <td className={`${CELDA} whitespace-nowrap`}>
                      <DosLineas
                        arriba={c.numero ? `Cabaña ${c.numero}` : c.cabana}
                        claseArriba="font-medium text-gray-900"
                        abajo={c.codigo}
                      />
                    </td>
                    <td className={`${CELDA} max-w-[14rem]`}>
                      <DosLineas
                        arriba={c.huesped ?? "—"}
                        tituloArriba={c.huesped ?? undefined}
                      />
                    </td>
                    <td className={`${CELDA} whitespace-nowrap`}>
                      {c.canal_nombre ?? (
                        <span className="text-gray-400">Sin definir</span>
                      )}
                    </td>
                    <td className={`${CELDA} whitespace-nowrap text-right`}>
                      <DosLineas
                        arriba={montoDe(c)}
                        claseArriba="font-semibold text-gray-900"
                        abajo={detalleDe(c)}
                      />
                    </td>
                    <td className={`${CELDA} whitespace-nowrap text-right`}>
                      <button
                        type="button"
                        onClick={() => setAbierta(c.reserva_id)}
                        className={
                          chip
                            ? `rounded-full px-2.5 py-1 text-xs font-semibold hover:opacity-80 ${chip.clase}`
                            : "rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                        }
                      >
                        {chip
                          ? c.estado === "canal"
                            ? `Cobra ${c.canal_nombre}`
                            : chip.texto
                          : "Registrar pago"}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {cobro && (
        <VentanaDelPago
          key={cobro.reserva_id}
          cobro={cobro}
          canales={q.data.canales}
          cajaAbierta={q.data.caja_abierta}
          onCerrar={() => setAbierta(null)}
        />
      )}
      {canales && (
        <QuienCobraCadaCanal
          canales={q.data.canales}
          onCerrar={() => setCanales(false)}
        />
      )}
    </section>
  );
}
