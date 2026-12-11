import SelectWithSearch from "../../components/selects/SelectWithSearch";
import { MEDIOS_DE_PAGO } from "../../constants/mediosDePago";
import type { PropuestaDeOrden } from "../../services/payments.service";
import type { EleccionDelSobrante } from "./decisionDelSobrante";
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

const opcion = (activa: boolean, color: "rojo" | "violeta" | "gris") =>
  `rounded-lg border px-3 py-1.5 text-sm font-semibold ${
    activa
      ? color === "rojo"
        ? "border-red-500 bg-red-600 text-white"
        : color === "violeta"
          ? "border-violet-500 bg-violet-600 text-white"
          : "border-gray-700 bg-gray-700 text-white"
      : "border-gray-300 bg-white text-gray-700 hover:bg-gray-50"
  }`;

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
  const cambiar = (parte: Partial<EleccionDelSobrante>) =>
    onCambio({ ...eleccion, ...parte });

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
        <div
          className={`rounded-lg border px-3 py-2 ${
            eleccion.destino === "reembolso"
              ? "border-red-200 bg-red-50"
              : "border-violet-200 bg-violet-50"
          }`}
        >
          <p className="mb-2 text-sm font-semibold text-gray-800">
            Sobran {clp(sobra.porDecidir)}: ¿se devuelven al cliente o se cobró
            un adicional?
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={opcion(eleccion.destino === "reembolso", "rojo")}
              onClick={() => cambiar({ destino: "reembolso" })}
            >
              Se devuelve al cliente
            </button>
            <button
              type="button"
              className={opcion(eleccion.destino === "adicional", "violeta")}
              onClick={() => cambiar({ destino: "adicional" })}
            >
              Se cobró un adicional
            </button>
          </div>

          {eleccion.destino === "reembolso" ? (
            <div className="mt-3 space-y-2">
              <p className="text-sm font-semibold text-red-700">
                Reembolso de {clp(sobra.porDecidir)} al cliente. ¿Ya se le
                devolvió?
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  className={opcion(eleccion.devuelto, "gris")}
                  onClick={() => cambiar({ devuelto: true })}
                >
                  Sí
                </button>
                <button
                  type="button"
                  className={opcion(!eleccion.devuelto, "gris")}
                  onClick={() => cambiar({ devuelto: false })}
                >
                  No
                </button>
                {!eleccion.devuelto && (
                  <span className="text-xs text-red-700">
                    Queda pendiente; se registra después en «Reembolsos».
                  </span>
                )}
              </div>
              {eleccion.devuelto && (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-xs font-semibold text-gray-600 whitespace-nowrap">
                      Fecha de la devolución
                    </label>
                    <input
                      type="date"
                      value={eleccion.fecha}
                      onChange={(e) => cambiar({ fecha: e.target.value })}
                      className="w-full rounded-lg border border-gray-300 px-2 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-gray-600 whitespace-nowrap">
                      Medio
                    </label>
                    <SelectWithSearch
                      options={MEDIOS_DE_PAGO.map((m) => ({
                        value: m,
                        label: m,
                      }))}
                      value={eleccion.medio}
                      onChange={(medio) => cambiar({ medio })}
                      placeholder="Medio"
                      searchPlaceholder="Buscar medio…"
                      noResultsText="Sin resultados"
                    />
                  </div>
                </div>
              )}
            </div>
          ) : (
            <p className="mt-3 text-xs text-violet-800">
              Sin reembolso: la cuota queda pagada con más de lo que vale y se
              marca en el plan.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
