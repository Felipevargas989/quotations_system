import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronRight } from "lucide-react";
import { useState } from "react";
import { getPorPagar, LLAVE_DEL_BANCO } from "../../services/banco.service";
import { hoyEnChile } from "../../utils/dates";
import { fechaCorta } from "../../utils/ordenesDeCompra";
import PestanasDeFacturacion from "../facturacion/PestanasDeFacturacion";
import RecibidosDelMes from "../facturacion/RecibidosDelMes";
import { pesos, porAntiguedad, porProveedor } from "./textos";

// FACTURAS RECIBIDAS (doc 29 §8.4). «Por pagar»: lo que se le debe a cada
// proveedor y desde cuándo; baja solo al cruzar el pago en Banco. «Todas» es
// el libro de compras del mes (doc 19 §9.28). Desde acá no se paga.

type Pestana = "por-pagar" | "todas";

const TARJETAS = [
  { clave: "total", titulo: "Por pagar", color: "text-amber-700" },
  { clave: "hasta30", titulo: "Hasta 30 días", color: "text-blue-700" },
  { clave: "hasta90", titulo: "De 31 a 90 días", color: "text-amber-700" },
  { clave: "masDe90", titulo: "Más de 90 días", color: "text-red-600" },
] as const;

function PorPagar() {
  const [abierto, setAbierto] = useState<string | null>(null);
  const { data, isPending, isError } = useQuery({
    queryKey: [...LLAVE_DEL_BANCO, "por-pagar"],
    queryFn: getPorPagar,
  });
  if (isPending) return <p className="text-sm text-gray-600">Cargando…</p>;
  if (isError)
    return (
      <p className="text-sm text-red-600">
        No se pudo leer lo que se debe. Vuelve a entrar en un momento.
      </p>
    );
  const hoy = hoyEnChile();
  const sumas = porAntiguedad(data, hoy);
  const deudas = porProveedor(data, hoy);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {TARJETAS.map((t) => (
          <div key={t.clave} className="rounded-xl bg-white p-4 shadow-sm">
            <p className="text-sm text-gray-700">{t.titulo}</p>
            <p
              className={`whitespace-nowrap text-xl font-bold sm:text-2xl ${t.color}`}
            >
              {pesos(sumas[t.clave].monto)}
            </p>
            <p className="text-xs text-gray-600">
              {sumas[t.clave].n === 1
                ? "1 factura"
                : `${sumas[t.clave].n} facturas`}
            </p>
          </div>
        ))}
      </div>
      <section className="rounded-xl bg-white p-4 shadow-sm">
        {deudas.length === 0 ? (
          <p className="text-sm text-gray-700">No se debe ninguna factura.</p>
        ) : (
          <div className="overflow-x-auto">
            <p className="mb-2 text-sm text-gray-600">
              Los días se cuentan desde la emisión. Al cruzar un pago en Banco,
              la factura sale de esta lista.
            </p>
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50 text-left text-gray-600">
                  <th className="px-2 py-2 font-medium">Proveedor</th>
                  <th className="px-2 py-2 text-right font-medium">Facturas</th>
                  <th className="px-2 py-2 text-right font-medium">Se debe</th>
                  <th className="whitespace-nowrap px-2 py-2 text-right font-medium">
                    Más antigua
                  </th>
                </tr>
              </thead>
              {deudas.map((d) => {
                const abierta = abierto === d.rut;
                const Flecha = abierta ? ChevronDown : ChevronRight;
                return (
                  <tbody key={d.rut} className="border-t border-gray-100">
                    <tr>
                      <td className="px-2 py-2">
                        <button
                          type="button"
                          aria-expanded={abierta}
                          onClick={() => setAbierto(abierta ? null : d.rut)}
                          className="flex items-start gap-1 text-left font-medium text-gray-900 hover:text-blue-700"
                        >
                          <Flecha
                            size={16}
                            className="mt-0.5 shrink-0 text-gray-500"
                          />
                          {d.proveedor}
                        </button>
                      </td>
                      <td className="px-2 py-2 text-right text-gray-700">
                        {d.facturas.length}
                      </td>
                      <td className="whitespace-nowrap px-2 py-2 text-right font-semibold text-gray-900">
                        {pesos(d.total)}
                      </td>
                      <td
                        className={`whitespace-nowrap px-2 py-2 text-right ${d.dias > 90 ? "font-semibold text-red-600" : "text-gray-700"}`}
                      >
                        {d.dias === 1 ? "1 día" : `${d.dias} días`}
                      </td>
                    </tr>
                    {abierta &&
                      d.facturas.map((f) => (
                        <tr key={f.id} className="bg-gray-50 text-gray-700">
                          <td className="py-1.5 pl-8 pr-2">
                            Factura {f.folio}
                          </td>
                          <td className="whitespace-nowrap px-2 py-1.5 text-right">
                            {fechaCorta(f.fecha)}
                          </td>
                          <td className="whitespace-nowrap px-2 py-1.5 text-right">
                            {pesos(f.saldo)}
                            {f.saldo !== f.total && (
                              <span className="block text-xs">
                                de {pesos(f.total)}
                              </span>
                            )}
                          </td>
                          <td />
                        </tr>
                      ))}
                  </tbody>
                );
              })}
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

export default function FacturasRecibidasPage() {
  const [pestana, setPestana] = useState<Pestana>("por-pagar");
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Facturas recibidas</h1>
        <p className="text-sm text-gray-600">
          Lo que nos facturan los proveedores. Desde aquí no se paga nada.
        </p>
      </div>
      <PestanasDeFacturacion<Pestana>
        pestanas={[
          { key: "por-pagar", label: "Por pagar" },
          { key: "todas", label: "Todas" },
        ]}
        valor={pestana}
        onCambio={setPestana}
      />
      {pestana === "por-pagar" ? <PorPagar /> : <RecibidosDelMes />}
    </div>
  );
}
