import { MESES } from "./historiaDeLaLista";
import type { MesDeLaLista } from "./rangoDeFechas";
import { clp } from "./solicitudes";

/** §9.69 (09-12): con un rango de varios meses, la línea de cada mes con
 *  su subtotal (lo emitido ese mes; lo por confirmar no suma). Las columnas
 *  de plata caen bajo Neto, IVA y Total. */
export default function SeparadorDeMes({ g }: { readonly g: MesDeLaLista }) {
  const nombre = g.mes
    ? `${MESES[Number(g.mes.slice(5, 7)) - 1]} ${g.mes.slice(0, 4)}`
    : "Sin fecha (por comprobar)";
  return (
    <tr className="border-t-2 border-gray-200 bg-blue-50/60 text-xs">
      <td colSpan={2} className="py-1.5 pl-2 font-semibold text-blue-900">
        <span className="capitalize">{nombre}</span>
        <span className="ml-2 font-normal text-blue-700">
          {g.cantidad} {g.cantidad === 1 ? "emitido" : "emitidos"}
        </span>
      </td>
      {[g.neto, g.iva, g.total].map((n, i) => (
        <td
          key={i}
          className={`whitespace-nowrap py-1.5 pr-2 text-right text-blue-900 ${i === 2 ? "font-semibold" : ""}`}
        >
          {clp(n)}
        </td>
      ))}
      <td colSpan={2} />
    </tr>
  );
}
