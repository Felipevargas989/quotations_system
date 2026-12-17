import type { CierreDeCaja } from "../../services/caja.service";
import { nombreDelMedio } from "../../constants/facturacion";
import { textoDeLosConceptos } from "./extrasDelPago";
import { Seccion } from "./PiezasDelDocumento";

// LOS PAGOS DE CABAÑAS QUE ENTRARON A LA CAJA (doc 26 §6, 05-12-2026).
// Desde el 16-12 (doc 26 §7) los registra recepción en «Cabañas», con la
// caja abierta. Cada pago con su reserva, el huésped, la cabaña, el medio y
// la hora.

const clp = (n: number) => `$${Math.round(n).toLocaleString("es-CL")}`;
const hora = (iso: string) =>
  new Date(iso).toLocaleTimeString("es-CL", {
    hour: "2-digit",
    minute: "2-digit",
  });

const CHIP = {
  efectivo: "border-green-200 bg-green-50 text-green-700",
  debito: "border-sky-200 bg-sky-50 text-sky-700",
  credito: "border-violet-200 bg-violet-50 text-violet-700",
  transferencia: "border-amber-200 bg-amber-50 text-amber-700",
  tarjeta: "border-sky-200 bg-sky-50 text-sky-700",
} as const;

export default function PagosDeAlohaDelCierre({
  cierre: c,
}: {
  readonly cierre: CierreDeCaja;
}) {
  const pagos = c.pagos_de_aloha ?? [];
  if (pagos.length === 0) return null;
  const total = pagos.reduce((s, p) => s + p.monto, 0);
  return (
    <Seccion titulo="Pagos de cabañas">
      <ul className="divide-y divide-gray-100 text-sm">
        {pagos.map((p) => (
          <li key={p.id} className="flex items-center gap-2 py-1.5">
            <span
              className={`whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium ${CHIP[p.medio]}`}
            >
              {nombreDelMedio(p.medio) ?? "Tarjeta"}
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
          </li>
        ))}
      </ul>
      <p className="text-xs text-gray-500">
        Total {clp(total)}. Ya están sumados arriba en «Según Eventia»; la
        boleta de la cabaña no cuenta plata otra vez.
        {pagos.some((p) => p.medio === "tarjeta") &&
          " Aloha no distingue débito de crédito: las tarjetas llenan primero el crédito declarado y el resto va a débito."}
      </p>
    </Seccion>
  );
}
