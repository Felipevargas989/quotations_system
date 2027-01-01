import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { getCruzados, LLAVE_DEL_BANCO } from "../../services/banco.service";
import { hoyEnChile } from "../../utils/dates";
import SelectorDeMes from "./SelectorDeMes";
import { conSigno, diaYMes, nombreDelMes, textoDelCruce } from "./textos";

// LO YA CRUZADO, mes a mes (doc 29 §8.3). Deshacer no borra: el movimiento
// vuelve a «Por revisar» y queda escrito quién lo hizo.

/** Así firma el motor lo que cruza solo. */
const AUTOMATICO = "Automático";

export default function Cruzados({
  banco,
  ultimo,
  ocupado,
  onDeshacer,
}: {
  readonly banco: string | null;
  /** El mes del último movimiento leído. */
  readonly ultimo?: string;
  readonly ocupado: boolean;
  readonly onDeshacer: (grupo: string) => void;
}) {
  const [mes, setMes] = useState(ultimo ?? hoyEnChile().slice(0, 7));
  const { data, isPending, isError } = useQuery({
    queryKey: [...LLAVE_DEL_BANCO, "cruzados", mes],
    queryFn: () => getCruzados(mes),
  });
  const filas = (data ?? []).filter((f) => !banco || f.banco === banco);

  const solos = filas.filter((f) => f.hecho_por === AUTOMATICO).length;

  return (
    <section className="rounded-xl bg-white p-4 shadow-sm">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <SelectorDeMes mes={mes} onCambio={setMes} />
        {data && (
          <p className="text-sm text-gray-600">
            {filas.length} cruzados ·{" "}
            <b className="text-green-700">{solos} solos</b>
          </p>
        )}
      </div>
      {isPending ? (
        <p className="py-6 text-sm text-gray-600">Cargando…</p>
      ) : isError ? (
        <p className="py-6 text-sm text-red-600">
          No se pudo leer lo cruzado. Vuelve a entrar en un momento.
        </p>
      ) : filas.length === 0 ? (
        <p className="py-6 text-sm text-gray-600">
          No hay movimientos cruzados en {nombreDelMes(mes)}.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 text-left text-gray-600">
                <th className="px-2 py-2 font-medium">Fecha</th>
                <th className="px-2 py-2 font-medium">Movimiento</th>
                <th className="px-2 py-2 text-right font-medium">Monto</th>
                <th className="px-2 py-2 font-medium">Cruzado con</th>
                <th className="px-2 py-2 font-medium">Quién</th>
                <th className="px-2 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filas.map((f) => (
                <tr key={`${f.id}-${f.grupo}`} className="align-top">
                  <td className="whitespace-nowrap px-2 py-2 text-gray-700">
                    {diaYMes(f.fecha)}
                  </td>
                  <td className="px-2 py-2 text-gray-900">
                    {f.glosa}
                    <span className="block text-xs text-gray-600">
                      {f.banco}
                    </span>
                  </td>
                  <td
                    className={`whitespace-nowrap px-2 py-2 text-right font-semibold ${f.monto > 0 ? "text-blue-700" : "text-gray-900"}`}
                  >
                    {conSigno(f.monto)}
                  </td>
                  <td className="px-2 py-2 text-gray-700">
                    {f.cruces.slice(0, 3).map((c, i) => (
                      <span key={i} className="block">
                        {textoDelCruce(c)}
                      </span>
                    ))}
                    {f.cruces.length > 3 && `y ${f.cruces.length - 3} más`}
                    {/* Por qué se cruzó solo: sin esto no se puede revisar. */}
                    {f.hecho_por === AUTOMATICO &&
                      f.cruces[0]?.clase === "factura" && (
                        <span className="block text-xs text-gray-600">
                          {f.cruces[0].detalle}
                        </span>
                      )}
                  </td>
                  <td className="whitespace-nowrap px-2 py-2 text-gray-700">
                    {f.hecho_por === AUTOMATICO ? (
                      <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-800">
                        Solo
                      </span>
                    ) : (
                      (f.hecho_por ?? "Clay")
                    )}
                  </td>
                  <td className="px-2 py-2 text-right">
                    <button
                      type="button"
                      disabled={ocupado}
                      onClick={() => onDeshacer(f.grupo)}
                      className="font-medium text-blue-700 hover:underline disabled:opacity-50"
                    >
                      Deshacer
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
