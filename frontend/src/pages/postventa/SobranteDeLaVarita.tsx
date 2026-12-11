import type { PropuestaDeOrden } from "../../services/payments.service";
import type { EleccionDelSobrante } from "./decisionDelSobrante";
import PreguntaDelSobrante from "./PreguntaDelSobrante";
import { formatISOUTCDateToString } from "../../utils/dates";

const clp = (n: number) => "$" + Math.round(n || 0).toLocaleString("es-CL");

/**
 * PAGARON DE MÁS (Felipe, 10-12-2026, caso 353; doc 14 §Ordenar pagos).
 * Arriba, lo que dicen los comprobantes contra lo que cuesta el evento.
 * Abajo, la pregunta: «¿Se devuelve al cliente o se cobró un adicional?».
 * Se devuelve: nace un reembolso, pendiente o ya devuelto con su fecha y
 * su medio. Se cobró un adicional: no hay reembolso y la cuota queda
 * pagada con más de lo que vale. La pantalla de la varita la dibuja cuando
 * la propuesta trae `sobra`.
 */

export default function SobranteDeLaVarita({
  propuesta,
  eleccion,
  onCambio,
}: {
  readonly propuesta: PropuestaDeOrden;
  readonly eleccion: EleccionDelSobrante;
  readonly onCambio: (e: EleccionDelSobrante) => void;
}) {
  const sobra = propuesta.sobra;
  if (!sobra) return null;
  return (
    <div className="space-y-3">
      <div className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm">
        <p className="mb-1 text-xs font-semibold text-gray-500">
          Lo que dicen los comprobantes
        </p>
        <table className="w-full">
          <tbody>
            {propuesta.pagos.map((p) => (
              <tr key={p.numero}>
                <td className="py-0.5 pr-2 text-gray-700">
                  {p.medio || "Pago"} {formatISOUTCDateToString(p.fecha)}
                  {p.cargado !== undefined && (
                    <span className="ml-1 text-xs text-amber-700">
                      (cargada {clp(p.cargado)})
                    </span>
                  )}
                </td>
                <td className="py-0.5 text-right whitespace-nowrap text-gray-800">
                  {clp(p.transferencia ?? p.monto)}
                </td>
              </tr>
            ))}
            <tr className="border-t border-gray-200">
              <td className="pt-1 pr-2 font-semibold text-gray-800">
                Total transferido
              </td>
              <td className="pt-1 text-right whitespace-nowrap font-semibold text-gray-800">
                {clp(sobra.transferido)}
              </td>
            </tr>
            <tr>
              <td className="pr-2 text-gray-700">El evento cuesta</td>
              <td className="text-right whitespace-nowrap text-gray-800">
                {clp(sobra.cuesta)}
              </td>
            </tr>
            <tr>
              <td className="pr-2 font-semibold text-red-700">Sobran</td>
              <td className="text-right whitespace-nowrap font-semibold text-red-700">
                {clp(sobra.sobra)}
              </td>
            </tr>
            {sobra.yaReembolsado > 0 && (
              <tr>
                <td className="pr-2 text-xs text-gray-500">ya es reembolso</td>
                <td className="text-right whitespace-nowrap text-xs text-gray-500">
                  {clp(sobra.yaReembolsado)}
                </td>
              </tr>
            )}
            {sobra.yaAdicional > 0 && (
              <tr>
                <td className="pr-2 text-xs text-gray-500">
                  ya es un adicional cobrado
                </td>
                <td className="text-right whitespace-nowrap text-xs text-gray-500">
                  {clp(sobra.yaAdicional)}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {sobra.porDecidir > 0 && (
        <PreguntaDelSobrante
          porDecidir={sobra.porDecidir}
          eleccion={eleccion}
          onCambio={onCambio}
        />
      )}
    </div>
  );
}
