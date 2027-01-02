import { useEffect, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import SelectWithSearch from "../../components/selects/SelectWithSearch";
import { getCuentas, getLibroMayor } from "../../services/contabilidad.service";
import {
  POR_PAGINA,
  TODO,
  contraparteDelLibro,
  descargarExcel,
  fechaDelLibro,
  mayorEnExcel,
  montoDelLibro,
  nombreDelTipo,
  rutDelLibro,
  saldoDelLibro,
} from "./libros";
import type { Periodo } from "./periodos";
import {
  BotonDescargar,
  Buscador,
  CELDA,
  NUMERO,
  NumeroDeAsiento,
  Paginas,
  TITULO,
} from "./PiezasDeLibro";
import { useBusca } from "./useBusca";

// EL LIBRO MAYOR (doc 29 §3.6, 02-01-2027), con las columnas del de Clay: una
// cuenta y todos sus movimientos, con el saldo después de cada uno.

const CLASES: Record<string, string> = {
  activo: "Activo",
  pasivo: "Pasivo",
  patrimonio: "Patrimonio",
  resultado: "Resultado",
};

export default function LibroMayor({
  periodo,
  cuenta,
  onCuenta,
  onAsiento,
}: {
  readonly periodo: Periodo;
  /** Vacía: la primera del plan de cuentas. */
  readonly cuenta: string;
  readonly onCuenta: (codigo: string) => void;
  readonly onAsiento: (id: string) => void;
}) {
  const { texto, setTexto, busca } = useBusca();
  const [pagina, setPagina] = useState(0);
  const { desde, hasta } = periodo;
  useEffect(() => setPagina(0), [cuenta, desde, hasta, busca]);

  const { data: cuentas = [] } = useQuery({
    queryKey: ["contabilidad", "cuentas"],
    queryFn: getCuentas,
  });
  const elegida = cuenta || (cuentas[0]?.codigo ?? "");
  const pedido = { desde, hasta, busca };
  const { data, isError, isFetching } = useQuery({
    queryKey: ["contabilidad", "mayor", elegida, pedido, pagina],
    queryFn: () =>
      getLibroMayor(elegida, {
        ...pedido,
        limite: POR_PAGINA,
        salto: pagina * POR_PAGINA,
      }),
    enabled: !!elegida,
    placeholderData: keepPreviousData,
  });

  const descargar = async () => {
    const todo = await getLibroMayor(elegida, {
      ...pedido,
      limite: TODO,
      salto: 0,
    });
    await descargarExcel(
      `Libro Mayor ${elegida} ${desde} a ${hasta}`,
      "Libro Mayor",
      mayorEnExcel(todo),
    );
  };

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <div className="w-full sm:w-96">
          <SelectWithSearch
            options={cuentas.map((c) => ({
              value: c.codigo,
              label: `${c.codigo} ${c.nombre}`,
              group: CLASES[c.clase],
            }))}
            value={elegida}
            onChange={onCuenta}
            placeholder="Elige una cuenta"
            searchPlaceholder="Código o nombre"
            tamano="sm"
            sinLimpiar
          />
        </div>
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
          No se pudo cargar el Libro Mayor.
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
                <th className={`${TITULO} ${NUMERO}`}>Débito</th>
                <th className={`${TITULO} ${NUMERO}`}>Crédito</th>
                <th className={`${TITULO} ${NUMERO}`}>Saldo</th>
                <th className={TITULO}>Documento</th>
                <th className={TITULO}>Contraparte</th>
                <th className={TITULO}>RUT</th>
                <th className={TITULO}>Tipo</th>
              </tr>
            </thead>
            <tbody>
              {pagina === 0 && (
                <tr className="text-gray-600">
                  <td className={CELDA} colSpan={4}>
                    Saldo anterior
                  </td>
                  <td className={`${CELDA} ${NUMERO} font-medium`}>
                    {saldoDelLibro(data.anterior)}
                  </td>
                  <td className={CELDA} colSpan={4} />
                </tr>
              )}
              {data.filas.map((f, i) => (
                <tr key={`${f.asiento}-${i}`} className="hover:bg-gray-50">
                  <td className={CELDA}>{fechaDelLibro(f.fecha)}</td>
                  <td className={`${CELDA} ${NUMERO}`}>
                    <NumeroDeAsiento
                      numero={f.numero}
                      onAbrir={() => onAsiento(f.asiento)}
                    />
                  </td>
                  <td className={`${CELDA} ${NUMERO}`}>
                    {montoDelLibro(f.debe)}
                  </td>
                  <td className={`${CELDA} ${NUMERO}`}>
                    {montoDelLibro(f.haber)}
                  </td>
                  <td className={`${CELDA} ${NUMERO} font-medium`}>
                    {saldoDelLibro(f.acumulado)}
                  </td>
                  <td
                    className={`${CELDA} max-w-[16rem] truncate`}
                    title={f.glosa}
                  >
                    {f.glosa}
                  </td>
                  <td
                    className={`${CELDA} max-w-[14rem] truncate`}
                    title={contraparteDelLibro(f)}
                  >
                    {contraparteDelLibro(f)}
                  </td>
                  <td className={CELDA}>{rutDelLibro(f.rut)}</td>
                  <td className={CELDA}>{nombreDelTipo(f.tipo)}</td>
                </tr>
              ))}
              <tr className="bg-gray-50 font-semibold">
                <td className={CELDA} colSpan={2}>
                  Total del período
                </td>
                <td className={`${CELDA} ${NUMERO}`}>
                  {saldoDelLibro(data.debe)}
                </td>
                <td className={`${CELDA} ${NUMERO}`}>
                  {saldoDelLibro(data.haber)}
                </td>
                <td className={`${CELDA} ${NUMERO}`}>
                  {saldoDelLibro(data.cierre)}
                </td>
                <td className={CELDA} colSpan={4} />
              </tr>
            </tbody>
          </table>
        </div>
      )}
      {data && data.sinAsiento.cuantos > 0 && (
        <p className="mt-3 text-xs font-medium text-amber-700">
          En el banco hay {data.sinAsiento.cuantos} movimientos sin asiento por{" "}
          {saldoDelLibro(data.sinAsiento.monto)}: no están en este libro.
        </p>
      )}
    </>
  );
}
