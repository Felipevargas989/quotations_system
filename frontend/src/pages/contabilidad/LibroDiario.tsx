import { Fragment, useEffect, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { getLibroDiario } from "../../services/contabilidad.service";
import {
  POR_PAGINA,
  TODO,
  contraparteDelLibro,
  descargarExcel,
  diarioEnExcel,
  fechaDelLibro,
  montoDelLibro,
  rutDelLibro,
  saldoDelLibro,
} from "./libros";
import type { Periodo } from "./periodos";
import {
  BotonDescargar,
  Buscador,
  CELDA,
  CuentaDelAsiento,
  NUMERO,
  NumeroDeAsiento,
  Paginas,
  TITULO,
} from "./PiezasDeLibro";
import { useBusca } from "./useBusca";

// EL LIBRO DIARIO (doc 29 §3.6, 02-01-2027), con las columnas del de Clay:
// todos los asientos en orden de fecha, cada uno con sus cuentas.

export default function LibroDiario({
  periodo,
  onCuenta,
  onAsiento,
}: {
  readonly periodo: Periodo;
  readonly onCuenta: (codigo: string) => void;
  readonly onAsiento: (id: string) => void;
}) {
  const { texto, setTexto, busca } = useBusca();
  const [pagina, setPagina] = useState(0);
  const { desde, hasta } = periodo;
  useEffect(() => setPagina(0), [desde, hasta, busca]);

  const pedido = { desde, hasta, busca };
  const { data, isError, isFetching } = useQuery({
    queryKey: ["contabilidad", "diario", pedido, pagina],
    queryFn: () =>
      getLibroDiario({
        ...pedido,
        limite: POR_PAGINA,
        salto: pagina * POR_PAGINA,
      }),
    placeholderData: keepPreviousData,
  });

  const descargar = async () => {
    const todo = await getLibroDiario({ ...pedido, limite: TODO, salto: 0 });
    await descargarExcel(
      `Libro Diario ${desde} a ${hasta}`,
      "Libro Diario",
      diarioEnExcel(todo),
    );
  };

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <Buscador texto={texto} onTexto={setTexto} />
        <div className="ml-auto flex items-center gap-3">
          {data && (
            <Paginas pagina={pagina} total={data.total} onPagina={setPagina} />
          )}
          <BotonDescargar descargar={descargar} />
        </div>
      </div>
      {isError && (
        <p className="py-6 text-sm text-gray-700">
          No se pudo cargar el Libro Diario.
        </p>
      )}
      {!data && !isError && (
        <p className="py-6 text-sm text-gray-600">Cargando…</p>
      )}
      {data && !isError && (
        <div
          className={`overflow-x-auto ${isFetching ? "opacity-60" : ""}`}
          aria-busy={isFetching}
        >
          <table className="w-full">
            <thead>
              <tr>
                <th className={TITULO}>Fecha</th>
                <th className={`${TITULO} ${NUMERO}`}>N° asiento</th>
                <th className={TITULO}>Cuenta</th>
                <th className={`${TITULO} ${NUMERO}`}>Débito</th>
                <th className={`${TITULO} ${NUMERO}`}>Crédito</th>
                <th className={TITULO}>Más información</th>
              </tr>
            </thead>
            <tbody>
              {data.asientos.map((a) => {
                const info = [
                  a.glosa,
                  contraparteDelLibro(a),
                  rutDelLibro(a.rut),
                ]
                  .filter(Boolean)
                  .join(" · ");
                return (
                  <Fragment key={a.asiento}>
                    {a.lineas.map((l, i) => {
                      // Un asiento, una línea más marcada arriba.
                      const celda = i
                        ? CELDA.replace("border-t border-gray-100", "")
                        : CELDA.replace("border-gray-100", "border-gray-300");
                      return (
                        <tr key={i}>
                          <td className={celda}>
                            {i === 0 && fechaDelLibro(a.fecha)}
                          </td>
                          <td className={`${celda} ${NUMERO}`}>
                            {i === 0 && (
                              <NumeroDeAsiento
                                numero={a.numero}
                                onAbrir={() => onAsiento(a.asiento)}
                              />
                            )}
                          </td>
                          <td className={celda}>
                            <CuentaDelAsiento
                              codigo={l.codigo}
                              nombre={l.cuenta}
                              onCuenta={onCuenta}
                            />
                          </td>
                          <td className={`${celda} ${NUMERO}`}>
                            {montoDelLibro(l.debe)}
                          </td>
                          <td className={`${celda} ${NUMERO}`}>
                            {montoDelLibro(l.haber)}
                          </td>
                          <td
                            className={`${celda} max-w-md truncate text-gray-600`}
                            title={info}
                          >
                            {i === 0 && info}
                          </td>
                        </tr>
                      );
                    })}
                  </Fragment>
                );
              })}
              <tr className="bg-gray-50 font-semibold">
                <td className={CELDA} colSpan={3}>
                  Total del período
                </td>
                <td className={`${CELDA} ${NUMERO}`}>
                  {saldoDelLibro(data.debe)}
                </td>
                <td className={`${CELDA} ${NUMERO}`}>
                  {saldoDelLibro(data.haber)}
                </td>
                <td className={CELDA} />
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
