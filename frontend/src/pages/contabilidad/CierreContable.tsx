import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, History, Lock, LockOpen } from "lucide-react";
import SelectorDeFiltro from "../../components/selects/SelectorDeFiltro";
import { toast } from "../../components/toast/Toast";
import { cerrarMes, getCierres } from "../../services/contabilidad.service";
import { humanizeApiError } from "../../utils/apiErrors";
import {
  avisoDeDistintos,
  haceCuanto,
  loQueHizo,
  mesYAnio,
  mesesDelAnio,
  soloElMes,
} from "./cierre";

// CIERRE Y APERTURA POR MES (doc 29 §3.8, 02-01-2027), como el de Clay: una
// tarjeta con su botón por mes y, abajo, quién cerró o abrió cada uno.

function TarjetaDelMes({
  mes,
  cerrado,
  porEmpezar,
  ocupado,
  onCambiar,
}: {
  readonly mes: string;
  readonly cerrado: boolean;
  /** Todavía no llega: no hay nada que cerrar. */
  readonly porEmpezar: boolean;
  readonly ocupado: boolean;
  readonly onCambiar: () => void;
}) {
  const Candado = cerrado ? Lock : LockOpen;
  return (
    <div className="overflow-hidden rounded-lg border border-gray-200 bg-white shadow-sm">
      <div
        className={`flex items-center justify-center gap-2 py-2 text-xs font-medium ${
          cerrado
            ? "bg-gray-200 text-gray-700"
            : porEmpezar
              ? "bg-gray-50 text-gray-500"
              : "bg-blue-600 text-white"
        }`}
      >
        <Candado size={16} aria-hidden />
        {cerrado ? "Cerrado" : porEmpezar ? "Por empezar" : "Abierto"}
      </div>
      <div className="p-3 text-center">
        <p className="mb-2 whitespace-nowrap text-sm text-gray-800">
          {mesYAnio(mes)}
        </p>
        <button
          type="button"
          disabled={ocupado || (porEmpezar && !cerrado)}
          onClick={onCambiar}
          className="w-full whitespace-nowrap rounded-lg bg-blue-50 px-2 py-1.5 text-sm font-semibold text-blue-700 hover:bg-blue-100 disabled:bg-gray-50 disabled:text-gray-400"
        >
          {cerrado ? "Abrir" : "Cerrar"} {soloElMes(mes)}
        </button>
      </div>
    </div>
  );
}

export default function CierreContable({
  meses,
  hoy,
}: {
  /** Los del panel: de ahí salen los años. */
  readonly meses: readonly string[];
  readonly hoy: string;
}) {
  const cliente = useQueryClient();
  const anios = [...new Set(meses.map((m) => m.slice(0, 4)))].filter(
    (a) => a <= hoy.slice(0, 4),
  );
  // En enero, lo que se cierra es el año que pasó.
  const deSiempre =
    hoy.endsWith("-01") && anios.length > 1
      ? anios[anios.length - 2]
      : hoy.slice(0, 4);
  const [anio, setAnio] = useState(deSiempre);
  const { data, isError } = useQuery({
    queryKey: ["contabilidad", "cierres"],
    queryFn: getCierres,
  });
  const cambio = useMutation({
    mutationFn: cerrarMes,
    onSuccess: (cierres, { mes, cerrar }) => {
      cliente.setQueryData(["contabilidad", "cierres"], cierres);
      cliente.invalidateQueries({ queryKey: ["contabilidad"] });
      toast.success(`${mesYAnio(mes)}: ${cerrar ? "cerrado" : "abierto"}.`);
    },
    onError: (e) =>
      toast.error(humanizeApiError(e, "No se pudo cambiar el mes.")),
  });

  if (isError)
    return (
      <p className="py-6 text-sm text-gray-700">
        No se pudieron cargar los cierres.
      </p>
    );
  if (!data) return <p className="py-6 text-sm text-gray-600">Cargando…</p>;
  const distintos = avisoDeDistintos(data);
  const ahora = new Date();

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-base font-semibold text-gray-900">
          Cierre / Apertura Meses Contables del {anio}
        </h3>
        <SelectorDeFiltro
          titulo="Año"
          opciones={anios.map((a) => ({ valor: a, nombre: a }))}
          valor={anio}
          sinFiltrar={deSiempre}
          onElegir={setAnio}
          haciaLaIzquierda
          grande
        />
      </div>
      {distintos && (
        <div className="mb-3 flex gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" />
          <p>{distintos}</p>
        </div>
      )}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {mesesDelAnio(anio).map((mes) => {
          const cerrado = data.cerrados.includes(mes);
          return (
            <TarjetaDelMes
              key={mes}
              mes={mes}
              cerrado={cerrado}
              porEmpezar={mes > hoy}
              ocupado={cambio.isPending}
              onCambiar={() => cambio.mutate({ mes, cerrar: !cerrado })}
            />
          );
        })}
      </div>

      <h3 className="mb-2 mt-6 flex items-center gap-2 text-base font-semibold text-gray-900">
        <History size={18} className="text-blue-600" aria-hidden />
        Historial de Cambios
      </h3>
      {data.historial.length ? (
        <div className="max-h-96 overflow-auto [contain:inline-size]">
          <table
            aria-label="Historial de Cambios"
            className="w-full text-left text-sm text-gray-800"
          >
            <tbody>
              {data.historial.map((h) => (
                <tr key={h.id} className="border-t border-gray-200">
                  <td className="whitespace-nowrap px-3 py-2">{h.por}</td>
                  <td className="whitespace-nowrap px-3 py-2">
                    {loQueHizo(h)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-gray-600">
                    {haceCuanto(h.en, ahora)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-sm text-gray-600">
          Todavía no se cierra ningún mes.
        </p>
      )}
    </>
  );
}
