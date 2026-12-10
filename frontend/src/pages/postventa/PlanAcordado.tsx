import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getPlanAcordado } from "../../services/payments.service";
import { formatISOUTCDateToString } from "../../utils/dates";

const clp = (n: number) => "$" + Math.round(n || 0).toLocaleString("es-CL");

/**
 * EL PLAN ACORDADO (doc 14 §Ordenar pagos, 10-12-2026): la foto del plan que
 * guardó la varita la primera vez que se apretó. Bajo el calendario, una
 * línea discreta «Plan acordado: 3 cuotas · ver» que despliega comentario,
 * vencimiento y monto. Sin varita apretada no hay línea.
 */
export default function PlanAcordado({
  quotationId,
}: {
  readonly quotationId: string;
}) {
  const [abierto, setAbierto] = useState(false);
  const { data: plan } = useQuery({
    queryKey: ["planAcordado", quotationId],
    queryFn: () => getPlanAcordado(quotationId),
    staleTime: 60_000,
  });
  if (!plan || plan.cuotas.length === 0) return null;
  const n = plan.cuotas.length;
  return (
    <div className="text-xs text-gray-500">
      <button
        type="button"
        onClick={() => setAbierto((a) => !a)}
        className="whitespace-nowrap hover:text-gray-700"
        aria-expanded={abierto}
      >
        Plan acordado: {n === 1 ? "1 cuota" : `${n} cuotas`} ·{" "}
        <span className="font-semibold text-blue-600">
          {abierto ? "ocultar" : "ver"}
        </span>
      </button>
      {abierto && (
        <table className="mt-1.5 w-full max-w-md">
          <tbody>
            {plan.cuotas.map((c) => (
              <tr key={c.payment_number} className="border-b border-gray-100">
                <td className="py-1 pr-2 whitespace-nowrap text-gray-700">
                  {c.payment_type || `Cuota ${c.payment_number}`}
                </td>
                <td className="py-1 px-2 whitespace-nowrap">
                  {formatISOUTCDateToString(c.due_date)}
                </td>
                <td className="py-1 pl-2 whitespace-nowrap text-right text-gray-700">
                  {clp(c.amount)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
