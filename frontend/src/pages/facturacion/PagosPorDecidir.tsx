import { useMutation } from "@tanstack/react-query";
import { toast } from "../../components/toast/Toast";
import { nombreDelMedio } from "../../constants/facturacion";
import {
  decidirPagoDeAloha,
  type CierreDeCaja,
  type PagoPorDecidir,
} from "../../services/caja.service";
import { humanizeApiError } from "../../utils/apiErrors";
import { diaYHora } from "./horaDelCierre";
import { clp } from "./solicitudes";

// LO QUE CAMBIÓ EN ALOHA CON LA CAJA YA CERRADA (doc 26 §7.5). Una caja
// cerrada no cambia sola: el pago que llegó tarde, o que anularon tarde,
// espera aquí a que quien revisa diga si cuenta en este cierre.

const diaMes = (fecha: string | null) =>
  fecha ? `${fecha.slice(8, 10)}-${fecha.slice(5, 7)}` : "";

const QUE_PASO: Record<
  PagoPorDecidir["porque"],
  (p: PagoPorDecidir) => string
> = {
  anulado: () => "Lo anularon en Aloha después del cierre",
  otro_dia: (p) =>
    `Lo anotaron en Aloha el ${diaYHora(p.registrado_en)}, con fecha ${diaMes(p.pagado_el)}`,
  doble: () =>
    "Con este pago la reserva queda pagada de más: puede estar repetido",
  caja_aprobada: () => "Llegó de Aloha con esta caja ya aprobada",
  manual_quitado: () => "Está en Aloha y se quitó el que anotó recepción",
};

export default function PagosPorDecidir({
  cierre: c,
  onCambio,
}: {
  readonly cierre: CierreDeCaja;
  readonly onCambio: (c: CierreDeCaja) => void;
}) {
  const decidir = useMutation({
    mutationFn: (x: { id: number; suma: boolean }) =>
      decidirPagoDeAloha(c.id, x.id, x.suma),
    onSuccess: onCambio,
    onError: (e) => toast.error(humanizeApiError(e, "No se pudo guardar.")),
  });
  const pagos = c.por_decidir ?? [];
  if (pagos.length === 0) return null;
  const boton =
    "whitespace-nowrap rounded-lg border border-gray-300 bg-white px-2.5 py-1 text-xs font-semibold text-gray-800 hover:bg-gray-50 disabled:opacity-50";
  return (
    <section
      aria-label="Pagos de Aloha por decidir"
      className="overflow-hidden rounded-lg border border-amber-200 bg-white"
    >
      <h2 className="bg-amber-100 px-4 py-2.5 text-sm font-semibold text-amber-900">
        {c.estado === "abierta"
          ? "Se decide al cerrar la caja"
          : `Falta decidir ${pagos.length === 1 ? "un pago" : `${pagos.length} pagos`} de Aloha`}
      </h2>
      <ul className="divide-y divide-gray-100 text-sm">
        {pagos.map((p) => (
          <li key={p.id} className="space-y-2 px-4 py-3">
            <div className="flex items-start gap-3">
              <span className="min-w-0 flex-1">
                <span className="block text-gray-900">
                  {[p.cabana, p.huesped].filter(Boolean).join(" · ") ||
                    p.codigo}
                </span>
                <span className="block text-xs text-gray-600">
                  {QUE_PASO[p.porque](p)}
                </span>
              </span>
              <span className="whitespace-nowrap text-right font-medium text-gray-900">
                {clp(p.monto)}
                <span className="block text-xs font-normal text-gray-500">
                  {nombreDelMedio(p.medio) ?? "Tarjeta"}
                </span>
              </span>
            </div>
            {c.estado !== "abierta" && (
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  disabled={decidir.isPending}
                  onClick={() => decidir.mutate({ id: p.id, suma: false })}
                  className={boton}
                >
                  {p.porque === "anulado"
                    ? "Quitarlo del cierre"
                    : "No es de esta caja"}
                </button>
                <button
                  type="button"
                  disabled={decidir.isPending}
                  onClick={() => decidir.mutate({ id: p.id, suma: true })}
                  className={boton}
                >
                  {p.porque === "anulado" ? "Dejarlo" : "Sumarlo a este cierre"}
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
