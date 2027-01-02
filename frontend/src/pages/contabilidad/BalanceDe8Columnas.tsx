import { useMemo, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { AlertTriangle } from "lucide-react";
import Interruptor from "../../components/Interruptor";
import MenuDeAcciones from "../../components/MenuDeAcciones";
import { getApertura, getBalance8 } from "../../services/contabilidad.service";
import AsientoDeApertura from "./AsientoDeApertura";
import {
  COLUMNAS,
  armarBalance8,
  balance8EnExcel,
  nombreDelResultado,
} from "./balance8";
import { descargarExcel, montoDelLibro, saldoDelLibro } from "./libros";
import { rotuloDeRango, type Periodo } from "./periodos";
import { BotonDescargar } from "./PiezasDeLibro";

// EL BALANCE DE 8 COLUMNAS (doc 29 §3.7, 02-01-2027), como el de Clay.

const NUMERO = "whitespace-nowrap px-2 py-2 text-right text-sm tabular-nums";
/** Cada par de columnas parte con una raya. */
const raya = (i: number) => (i % 2 === 0 ? "border-l border-l-gray-200" : "");
/** La cuenta queda a la vista al deslizar hacia el lado. */
const CUENTA =
  "sticky left-0 max-w-[11rem] truncate px-3 py-2 text-left text-sm sm:max-w-[20rem]";

function FilaDeCierre({
  nombre,
  valores,
  fuerte,
}: {
  readonly nombre: string;
  readonly valores: readonly number[];
  readonly fuerte?: boolean;
}) {
  const fondo = fuerte ? "bg-blue-50 font-semibold" : "bg-gray-50 font-medium";
  return (
    <tr className="text-gray-900">
      <td className={`${CUENTA} border-t border-gray-200 ${fondo}`}>
        {nombre}
      </td>
      {valores.map((x, i) => (
        <td
          key={i}
          className={`${NUMERO} ${raya(i)} border-t border-t-gray-200 ${fondo}`}
        >
          {montoDelLibro(x)}
        </td>
      ))}
    </tr>
  );
}

export default function BalanceDe8Columnas({
  periodo,
  anio,
  onCuenta,
}: {
  readonly periodo: Periodo;
  /** El año en curso: el que se abre. */
  readonly anio: number;
  readonly onCuenta: (codigo: string) => void;
}) {
  const [provisiones, setProvisiones] = useState(true);
  const pedido = {
    desde: periodo.desde,
    hasta: periodo.hasta,
    provisiones: provisiones ? ("si" as const) : ("no" as const),
  };
  const { data, isError, isFetching } = useQuery({
    queryKey: ["contabilidad", "balance8", pedido],
    queryFn: () => getBalance8(pedido),
    placeholderData: keepPreviousData,
  });
  const [abriendo, setAbriendo] = useState(false);
  const { data: apertura } = useQuery({
    queryKey: ["contabilidad", "apertura", anio],
    queryFn: () => getApertura(anio),
  });
  const armado = useMemo(() => armarBalance8(data?.cuentas ?? []), [data]);

  if (isError)
    return (
      <p className="py-6 text-sm text-gray-700">
        No se pudo cargar el Balance de 8 Columnas.
      </p>
    );
  if (!data) return <p className="py-6 text-sm text-gray-600">Cargando…</p>;

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm text-gray-700">
        <span className="whitespace-nowrap">
          Saldo en el banco:{" "}
          <strong className="text-gray-900">
            ${saldoDelLibro(data.banco)}
          </strong>
        </span>
        <span className="whitespace-nowrap">
          Saldo contable:{" "}
          <strong className="text-gray-900">
            ${saldoDelLibro(data.contable)}
          </strong>
        </span>
        <span className="flex items-center gap-2 whitespace-nowrap">
          <Interruptor
            prendido={provisiones}
            onCambiar={setProvisiones}
            etiqueta="Incluir las provisiones"
          />
          Con provisiones
        </span>
        <div className="ml-auto flex items-center gap-2">
          <BotonDescargar
            descargar={() =>
              descargarExcel(
                `Balance 8 Columnas ${periodo.desde} a ${periodo.hasta}`,
                "Balance 8 Columnas",
                balance8EnExcel(armado),
              )
            }
          />
          <MenuDeAcciones
            acciones={[
              {
                texto: `Asiento de Apertura al 01-01-${anio}`,
                alElegir: () => setAbriendo(true),
              },
            ]}
          />
        </div>
      </div>
      {abriendo && (
        <AsientoDeApertura anio={anio} onCerrar={() => setAbriendo(false)} />
      )}
      {apertura?.guardado && !apertura.guardado.alDia && (
        <p className="mb-3 flex items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <AlertTriangle size={16} className="shrink-0" />
          Los libros de {anio - 1} cambiaron después del asiento de apertura:
          ábrelo en el menú «⋯» y guárdalo de nuevo.
        </p>
      )}
      {!armado.cuadra && (
        <p className="mb-3 flex items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <AlertTriangle size={16} className="shrink-0" />
          El balance no cuadra: vuelve a cargar los libros.
        </p>
      )}
      {armado.filas.length === 0 ? (
        <p className="py-6 text-sm text-gray-600">
          No hay asientos en {rotuloDeRango(periodo.desde, periodo.hasta)}.
        </p>
      ) : (
        <div
          className={`isolate max-h-[75vh] overflow-auto rounded-lg border border-gray-200 ${isFetching ? "opacity-60" : ""}`}
          aria-busy={isFetching}
        >
          <table className="w-full border-separate border-spacing-0">
            <thead className="sticky top-0 z-20">
              <tr>
                <th className={`${CUENTA} z-10 bg-gray-50`} />
                {COLUMNAS.map((c) => (
                  <th
                    key={c.grupo}
                    colSpan={2}
                    className="border-l border-gray-200 bg-gray-50 px-2 pt-2 text-center text-sm font-semibold text-gray-700"
                  >
                    {c.grupo}
                  </th>
                ))}
              </tr>
              <tr>
                <th
                  className={`${CUENTA} z-10 bg-gray-50 font-medium text-gray-600`}
                >
                  Cuenta
                </th>
                {COLUMNAS.flatMap((c) => c.nombres).map((n, i) => (
                  <th
                    key={n}
                    className={`${NUMERO} ${raya(i)} bg-gray-50 font-medium text-gray-600`}
                  >
                    {n}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {armado.filas.map((f) => (
                <tr key={f.codigo} className="group">
                  <td
                    className={`${CUENTA} border-t border-gray-100 bg-white group-hover:bg-gray-50`}
                  >
                    <button
                      type="button"
                      title={`${f.codigo} ${f.nombre}`}
                      onClick={() => onCuenta(f.codigo)}
                      className="block w-full truncate text-left text-blue-700 hover:underline"
                    >
                      <span className="tabular-nums">{f.codigo}</span>{" "}
                      {f.nombre}
                    </button>
                  </td>
                  {f.valores.map((x, i) => (
                    <td
                      key={i}
                      className={`${NUMERO} ${raya(i)} border-t border-t-gray-100 text-gray-800 group-hover:bg-gray-50`}
                    >
                      {montoDelLibro(x)}
                    </td>
                  ))}
                </tr>
              ))}
              <FilaDeCierre nombre="Sumas" valores={armado.sumas} />
              <FilaDeCierre
                nombre={nombreDelResultado(armado.ganancia)}
                valores={armado.resultado}
              />
              <FilaDeCierre nombre="Total" valores={armado.total} fuerte />
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
