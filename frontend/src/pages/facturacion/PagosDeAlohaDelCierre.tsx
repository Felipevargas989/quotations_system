import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Pencil } from "lucide-react";
import { toast } from "../../components/toast/Toast";
import { nombreDelMedio } from "../../constants/facturacion";
import {
  corregirPagoDeCabana,
  type CierreDeCaja,
  type ParteDelPago,
} from "../../services/caja.service";
import { humanizeApiError } from "../../utils/apiErrors";
import { textoDeLosConceptos } from "./extrasDelPago";
import { diaYHora, hora } from "./horaDelCierre";
import MedioDelPagoDeCabana from "./MedioDelPagoDeCabana";
import { Seccion } from "./PiezasDelDocumento";

// LOS PAGOS DE CABAÑAS QUE ENTRARON A LA CAJA (doc 26 §6, 05-12-2026).
// Desde el 16-12 (doc 26 §7) los registra recepción en «Cabañas», con la
// caja abierta. Cada pago con su reserva, el huésped, la cabaña, el medio y
// la hora. Con la caja cerrada, quien revisa corrige con qué se pagó o lo
// divide en dos medios (doc 19 §9.89).

const clp = (n: number) => `$${Math.round(n).toLocaleString("es-CL")}`;

const CHIP = {
  efectivo: "border-green-200 bg-green-50 text-green-700",
  debito: "border-sky-200 bg-sky-50 text-sky-700",
  credito: "border-violet-200 bg-violet-50 text-violet-700",
  transferencia: "border-amber-200 bg-amber-50 text-amber-700",
  tarjeta: "border-sky-200 bg-sky-50 text-sky-700",
} as const;

export default function PagosDeAlohaDelCierre({
  cierre: c,
  onCambio,
}: {
  readonly cierre: CierreDeCaja;
  /** El cierre como quedó, con la diferencia recalculada. */
  readonly onCambio: (c: CierreDeCaja) => void;
}) {
  const [abierto, setAbierto] = useState<number | null>(null);
  const corregir = useMutation({
    mutationFn: (v: { pagoId: number; partes: ParteDelPago[] }) =>
      corregirPagoDeCabana(c.id, v.pagoId, v.partes),
    onSuccess: (nuevo) => {
      onCambio(nuevo);
      setAbierto(null);
    },
    onError: (e) =>
      toast.error(humanizeApiError(e, "No se pudo corregir el pago.")),
  });
  const pagos = c.pagos_de_aloha ?? [];
  if (pagos.length === 0) return null;
  const total = pagos.reduce((s, p) => s + p.monto, 0);
  return (
    <Seccion titulo="Pagos de cabañas">
      <ul className="divide-y divide-gray-100 text-sm">
        {pagos.map((p) => (
          <li key={p.id} className="py-1.5">
            <div className="flex items-center gap-2">
              <span className="flex flex-col items-start gap-1">
                {(p.partes ?? [p]).map((x) => (
                  <span
                    key={x.medio}
                    className={`whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium ${CHIP[x.medio]}`}
                  >
                    {nombreDelMedio(x.medio) ?? "Tarjeta"}
                    {p.partes ? ` ${clp(x.monto)}` : ""}
                  </span>
                ))}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate">
                  {p.huesped ?? "Huésped"}
                  {p.cabana ? ` · ${p.cabana}` : ""}
                </span>
                {!!p.conceptos?.length && (
                  <span className="block text-xs text-gray-700">
                    {textoDeLosConceptos(p.conceptos, p.monto)}
                  </span>
                )}
                <span className="block text-xs text-gray-500">
                  {hora(p.registrado_en)}
                  {p.codigo ? ` · reserva ${p.codigo}` : ""}
                </span>
              </span>
              <span className="whitespace-nowrap text-right font-medium">
                {clp(p.monto)}
              </span>
              {/* El motor de antes no manda `cambios`. */}
              {c.estado !== "abierta" && p.cambios && (
                <button
                  type="button"
                  aria-label={`Corregir el medio de ${p.cabana ?? p.huesped ?? "la cabaña"}`}
                  title="Corregir el medio"
                  onClick={() => setAbierto(abierto === p.id ? null : p.id)}
                  className="rounded p-1 text-blue-500 hover:bg-blue-50 hover:text-blue-700"
                >
                  <Pencil className="h-4 w-4" />
                </button>
              )}
            </div>
            {(p.cambios ?? []).map((x) => (
              <p key={x.en} className="mt-0.5 text-xs text-gray-500">
                Antes:{" "}
                {x.antes
                  .map(
                    (a) =>
                      `${nombreDelMedio(a.medio) ?? "Tarjeta"} ${clp(a.monto)}`,
                  )
                  .join(" y ")}
                . Lo corrigió {x.por ?? "—"}, {diaYHora(x.en)}
              </p>
            ))}
            {abierto === p.id && (
              <div className="mt-2">
                <MedioDelPagoDeCabana
                  pago={p}
                  guardando={corregir.isPending}
                  onGuardar={(partes) =>
                    corregir.mutate({ pagoId: p.id, partes })
                  }
                  onCancelar={() => setAbierto(null)}
                />
              </div>
            )}
          </li>
        ))}
      </ul>
      <p className="text-xs text-gray-500">
        Total {clp(total)}. Ya están sumados arriba en «Eventia»; la boleta de
        la cabaña no cuenta plata otra vez.
        {pagos.some((p) => p.medio === "tarjeta") &&
          " Aloha no distingue débito de crédito: las tarjetas llenan primero el crédito declarado y el resto va a débito."}
      </p>
    </Seccion>
  );
}
