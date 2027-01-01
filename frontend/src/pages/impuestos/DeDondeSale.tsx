import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ChevronRight } from "lucide-react";
import { useState } from "react";
import { toast } from "../../components/toast/Toast";
import {
  guardarImpuestoUnico,
  LLAVE_DE_IMPUESTOS,
  type MesDeImpuestos,
} from "../../services/impuestos.service";
import { humanizeApiError } from "../../utils/apiErrors";
import { pesos } from "../banco/textos";
import { lineasDelMes } from "./lineas";

// Cada línea del F29 con los documentos de donde sale (doc 29 §9.2).

/** El único dato que no está en el SII: sale de las liquidaciones. */
function ImpuestoDeLosSueldos({ mes }: { readonly mes: MesDeImpuestos }) {
  const queryClient = useQueryClient();
  const [valor, setValor] = useState(
    mes.sueldosConfirmados ? String(mes.sueldos) : "",
  );
  const guardar = useMutation({
    mutationFn: guardarImpuestoUnico,
    onSuccess: () => {
      toast.success("Guardado.");
      return queryClient.invalidateQueries({ queryKey: LLAVE_DE_IMPUESTOS });
    },
    onError: (e) => toast.error(humanizeApiError(e, "No se pudo guardar.")),
  });
  return (
    <form
      className="mt-1 flex items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        guardar.mutate({ mes: mes.mes, monto: Number(valor) });
      }}
    >
      <input
        inputMode="numeric"
        aria-label="Impuesto de los sueldos"
        placeholder="0 si no hubo"
        value={valor}
        onChange={(e) =>
          setValor(e.target.value.replace(/\D/g, "").slice(0, 9))
        }
        className="w-32 rounded-lg border border-gray-300 px-2 py-1 text-sm"
      />
      <button
        type="submit"
        disabled={!valor || guardar.isPending}
        className="rounded-lg border border-gray-300 bg-white px-2 py-1 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
      >
        Guardar
      </button>
    </form>
  );
}

export default function DeDondeSale({ mes }: { readonly mes: MesDeImpuestos }) {
  const [abierta, setAbierta] = useState<string | null>(null);
  return (
    <table className="w-full text-sm">
      {lineasDelMes(mes).map((l) => {
        const abierto = abierta === l.clave;
        const Flecha = abierto ? ChevronDown : ChevronRight;
        return (
          <tbody key={l.clave} className="border-t border-gray-100">
            <tr>
              <td className="px-2 py-2 align-top">
                {l.detalle.length > 0 ? (
                  <button
                    type="button"
                    aria-expanded={abierto}
                    onClick={() => setAbierta(abierto ? null : l.clave)}
                    className="flex items-start gap-1 text-left font-medium text-gray-900 hover:text-blue-700"
                  >
                    <Flecha
                      size={16}
                      className="mt-0.5 shrink-0 text-gray-500"
                    />
                    {l.nombre}
                  </button>
                ) : (
                  <span className="pl-5 font-medium text-gray-900">
                    {l.nombre}
                  </span>
                )}
                <div className="pl-5">
                  {l.nota && <p className="text-xs text-gray-600">{l.nota}</p>}
                  {l.clave === "sueldos" && mes.estado === "por_declarar" && (
                    <ImpuestoDeLosSueldos mes={mes} />
                  )}
                </div>
              </td>
              <td
                className={`whitespace-nowrap px-2 py-2 text-right align-top font-semibold ${l.monto < 0 ? "text-green-700" : "text-gray-900"}`}
              >
                {pesos(l.monto)}
              </td>
            </tr>
            {abierto &&
              l.detalle.map((d, i) => (
                <tr key={i} className="bg-gray-50 text-gray-700">
                  <td className="py-1.5 pl-8 pr-2">{d.texto}</td>
                  <td className="whitespace-nowrap px-2 py-1.5 text-right">
                    {pesos(d.monto)}
                  </td>
                </tr>
              ))}
          </tbody>
        );
      })}
      <tfoot className="border-t-2 border-gray-300">
        <tr>
          <th className="px-2 py-3 text-left text-base">Total a pagar</th>
          <td className="whitespace-nowrap px-2 py-3 text-right text-base font-bold text-blue-700">
            {pesos(mes.total)}
          </td>
        </tr>
      </tfoot>
    </table>
  );
}
