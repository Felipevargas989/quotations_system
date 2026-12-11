import { ExternalLink } from "lucide-react";
import { useState } from "react";
import type {
  FichaDeMercado,
  GanadaDelMercado,
} from "../../services/competencia.service";
import { formatCurrency } from "../../utils/currencies";
import { formatFechaEvento } from "../../utils/dates";
import {
  comoNombre,
  type GrupoDeGanadas,
  NOMBRE_DEL_TIPO,
  porComprador,
  porMes,
  textoDeHastaCuando,
  textoDeLos3Anios,
  textoDeLos90Dias,
} from "./ganadasDelCompetidor";
import { urlMercadoPublico } from "./oportunidades.utils";

// «LO QUE HA GANADO» en la ficha de un competidor (decisión 164 del doc 17):
// las últimas 30 del rubro, licitaciones y compras ágiles, del mercado de
// ChileCompra; en una lista, por mes o por comprador. Arriba, hasta cuándo
// llegan los datos: las compras ágiles del mes en curso llegan los primeros
// días del mes siguiente. Si la consulta al mercado falló, lo dice en su
// lugar: no es lo mismo que «no ganó nada».

type Vista = "ultimas" | "mes" | "comprador";

const COLOR_DEL_TIPO: Record<GanadaDelMercado["tipo"], string> = {
  licitacion: "bg-sky-50 text-sky-800",
  compra_agil: "bg-amber-50 text-amber-800",
};

export default function LoQueHaGanado({
  ganadas,
  error = false,
}: {
  readonly ganadas?: FichaDeMercado["ganadas"];
  readonly error?: boolean;
}) {
  const [vista, setVista] = useState<Vista>("ultimas");
  if (!ganadas) {
    if (!error) return null;
    return (
      <section className="bg-white rounded-lg shadow p-5 space-y-1">
        <h2 className="text-sm font-semibold text-gray-900">
          Lo que ha ganado
        </h2>
        <p role="alert" className="text-sm text-amber-800">
          No pudimos traer lo que ha ganado. Vuelve a abrir la ficha en un rato;
          lo de las actas, más abajo, sí está.
        </p>
      </section>
    );
  }
  const { resumen, ultimas, hasta } = ganadas;
  const hastaCuando = textoDeHastaCuando(hasta);
  const grupos: GrupoDeGanadas[] =
    vista === "mes"
      ? porMes(ultimas)
      : vista === "comprador"
        ? porComprador(ultimas)
        : [{ clave: "todas", titulo: "", ganadas: ultimas, monto: 0 }];
  return (
    <section className="bg-white rounded-lg shadow p-5 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-gray-900">
            Lo que ha ganado
          </h2>
          {resumen && (
            <p className="text-sm text-gray-700">
              {textoDeLos90Dias(resumen)} · {textoDeLos3Anios(resumen)}
            </p>
          )}
          {hastaCuando && (
            <p className="text-xs text-gray-500">{hastaCuando}</p>
          )}
        </div>
        {ultimas.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["ultimas", `Últimas ${ultimas.length}`],
                ["mes", "Por mes"],
                ["comprador", "Por comprador"],
              ] as const
            ).map(([clave, nombre]) => (
              <button
                key={clave}
                type="button"
                aria-pressed={vista === clave}
                onClick={() => setVista(clave)}
                className={`px-2.5 py-1 text-xs rounded-lg border ${
                  vista === clave
                    ? "border-blue-600 bg-blue-50 text-blue-800 font-semibold"
                    : "border-gray-200 bg-white text-gray-600 hover:text-gray-900"
                }`}
              >
                {nombre}
              </button>
            ))}
          </div>
        )}
      </div>
      {ultimas.length === 0 ? (
        <p className="py-4 text-center text-sm text-gray-500">
          No ganó nada de tu rubro en los 3 años que guarda el mercado.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-gray-500 border-b border-gray-200">
                <th className="py-1.5 pr-3 font-medium">Fecha</th>
                <th className="py-1.5 pr-3 font-medium">Tipo</th>
                <th className="py-1.5 pr-3 font-medium">Comprador</th>
                <th className="py-1.5 pr-3 font-medium">Qué</th>
                <th className="py-1.5 font-medium text-right">Monto</th>
              </tr>
            </thead>
            {grupos.map((g) => (
              <tbody key={g.clave}>
                {vista !== "ultimas" && (
                  <tr className="bg-gray-50">
                    <td
                      colSpan={5}
                      className="py-1.5 px-2 text-xs font-semibold text-gray-700"
                    >
                      {g.titulo} · {g.ganadas.length}{" "}
                      {g.ganadas.length === 1 ? "ganada" : "ganadas"}
                      {g.monto > 0 && ` · ${formatCurrency(g.monto, "CLP")}`}
                    </td>
                  </tr>
                )}
                {g.ganadas.map((x) => (
                  <FilaGanada key={`${g.clave}-${x.codigo}`} g={x} />
                ))}
              </tbody>
            ))}
          </table>
        </div>
      )}
    </section>
  );
}

function FilaGanada({ g }: { readonly g: GanadaDelMercado }) {
  return (
    <tr className="border-b border-gray-100 align-top">
      <td className="py-1.5 pr-3 whitespace-nowrap text-gray-700">
        {formatFechaEvento(g.fecha, "medio")}
      </td>
      <td className="py-1.5 pr-3 whitespace-nowrap">
        <span
          className={`px-1.5 py-0.5 text-xs rounded ${COLOR_DEL_TIPO[g.tipo]}`}
        >
          {NOMBRE_DEL_TIPO[g.tipo]}
        </span>
      </td>
      <td className="py-1.5 pr-3 text-gray-700">
        {comoNombre(g.organismo) || "—"}
        {g.comuna && (
          <span className="text-xs text-gray-500"> · {g.comuna}</span>
        )}
      </td>
      <td className="py-1.5 pr-3 text-gray-900">
        <span className="line-clamp-1" title={g.nombre ?? undefined}>
          {g.nombre ?? g.codigo}
        </span>
        <a
          href={urlMercadoPublico(g.codigo, g.tipo)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-0.5 text-xs text-blue-700 hover:underline"
        >
          {g.codigo}
          <ExternalLink size={12} />
        </a>
      </td>
      <td className="py-1.5 whitespace-nowrap text-right font-semibold text-gray-900">
        {g.monto != null ? formatCurrency(g.monto, "CLP") : "—"}
      </td>
    </tr>
  );
}
