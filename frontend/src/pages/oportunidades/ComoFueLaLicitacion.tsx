import { Gavel } from "lucide-react";
import type { ReactNode } from "react";
import type {
  EvaluacionDelActa,
  LineaDelActa,
  OferenteDelActa,
} from "../../services/aprendizajes.service";
import { enOrdenDelActa, lugarDe, resultadoDe } from "./comoFue";

// CÓMO FUE LA LICITACIÓN (decisión 165 del doc 17, 14-12). Felipe, con la
// 1532886-7-LE26 recién ganada: "una vez que se lee el acta, decir esto fue
// lo que evaluó la comisión, con los puntajes, con todo, como para tener en
// vista qué ocurrió... Primero tener como el pronóstico que hace la IA y
// luego tener lo que dice el acta". Con la maqueta: "Sí, constrúyela".
// Una tarjeta por línea: el puntaje de la comisión en grande y, debajo, el
// que se había pronosticado; el resultado en una frase y los puntos de cada
// criterio. Lo que el acta no trae se dice, no se calcula.
// 14-12, con la segunda maqueta: "una sola matriz que tuviera lo que fue
// realmente y el pronóstico, lo que fue punto por punto". La tabla pone
// bajo cada número de la comisión, en chico, el de la IA; el pronóstico
// detallado ya no se muestra aparte.

type Prediccion = "acerto" | "fallo" | "sin_prediccion";

const ACIERTO: Record<Prediccion, string> = {
  acerto: "La IA acertó al ganador.",
  fallo: "La IA no acertó al ganador.",
  sin_prediccion: "",
};

/** Lo que pronosticó la IA de «fuera de bases», en las palabras del acta. */
const FUERA_SEGUN_LA_IA = { si: "No", no: "Sí", dudoso: "Dudoso" } as const;

/** Dos puntajes distintos, más allá del redondeo. */
const distintos = (a: number | null, b: number | null | undefined) =>
  a !== null && b !== null && b !== undefined && Math.abs(a - b) >= 0.05;

const COLUMNAS: Record<number, string> = {
  1: "",
  2: "sm:grid-cols-2",
  3: "sm:grid-cols-3",
};

const CHIP = {
  gano: "bg-green-100 text-green-800",
  evaluada: "bg-blue-50 text-blue-800",
  fuera: "bg-red-100 text-red-800",
} as const;

const enNumero = (n: number | null) =>
  n === null ? "—" : n.toLocaleString("es-CL");

/** «2026-12-11» → «11-12». */
const diaYMes = (fecha: string) =>
  fecha.split("-").reverse().slice(0, 2).join("-");

export default function ComoFueLaLicitacion({
  evaluacion,
  prediccion = "sin_prediccion",
}: {
  readonly evaluacion: EvaluacionDelActa;
  readonly prediccion?: Prediccion;
}) {
  return (
    <>
      {evaluacion.lineas.map((l) => (
        <LineaEvaluada
          key={l.nombre}
          linea={l}
          fecha={evaluacion.fecha}
          unica={evaluacion.lineas.length === 1}
          acierto={ACIERTO[prediccion]}
        />
      ))}
    </>
  );
}

function LineaEvaluada({
  linea,
  fecha,
  unica,
  acierto,
}: {
  readonly linea: LineaDelActa;
  readonly fecha: string | null;
  readonly unica: boolean;
  readonly acierto: string;
}) {
  const oferentes = enOrdenDelActa(linea);
  const r = resultadoDe(linea);
  const titulo =
    unica && !linea.nombre
      ? "Cómo fue la licitación"
      : `Cómo fue: ${linea.nombre}`;
  const hayPuntos = oferentes.some((o) => o.puntos.some((p) => p !== null));
  return (
    <article
      aria-label={titulo}
      className={`rounded-xl border-2 bg-white p-4 space-y-3 ${
        r.ganasteTu ? "border-green-300" : "border-gray-300"
      }`}
    >
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-base font-semibold text-gray-900">
          <Gavel size={16} /> {titulo}
        </h3>
        <span className="text-xs text-gray-500 whitespace-nowrap">
          Según el acta{fecha ? ` del ${diaYMes(fecha)}` : ""}
        </span>
      </header>

      <div
        className={`grid gap-3 ${COLUMNAS[oferentes.length] ?? "sm:grid-cols-2 lg:grid-cols-4"}`}
      >
        {oferentes.map((o) => (
          <Oferente key={o.nombre} o={o} lugar={lugarDe(linea, o)} />
        ))}
      </div>

      <div
        className={`rounded-lg border p-3 space-y-1 ${
          r.ganasteTu
            ? "border-green-300 bg-green-50 text-green-900"
            : "border-amber-200 bg-amber-50 text-amber-900"
        }`}
      >
        <p className="text-sm font-semibold">{r.titulo}</p>
        {r.detalle && <p className="text-xs">{r.detalle}</p>}
        {linea.que_lo_definio && (
          <p className="text-sm">{linea.que_lo_definio}</p>
        )}
      </div>

      {hayPuntos ? (
        <TablaDePuntos linea={linea} oferentes={oferentes} />
      ) : (
        <p className="text-sm text-gray-600">
          El acta no trae los puntos de cada criterio.
        </p>
      )}
      {acierto && <p className="text-xs text-gray-500">{acierto}</p>}
    </article>
  );
}

function Oferente({
  o,
  lugar,
}: {
  readonly o: OferenteDelActa;
  readonly lugar: string;
}) {
  const p = o.pronostico;
  return (
    <div
      className={`min-w-0 rounded-lg border p-3 ${
        o.es_tuya ? "border-blue-300 bg-blue-50" : "border-gray-200 bg-white"
      }`}
    >
      <p
        className={`truncate text-xs font-semibold ${o.es_tuya ? "text-blue-700" : "text-gray-500"}`}
        title={o.nombre}
      >
        {o.nombre}
        {o.es_tuya ? " (tú)" : ""}
      </p>
      <p className="text-2xl font-semibold text-gray-900">
        {enNumero(o.total)}
      </p>
      <p className="text-sm text-gray-800">{o.precio || "Sin precio"}</p>
      <span
        className={`mt-2 inline-block px-1.5 py-0.5 text-xs font-semibold rounded whitespace-nowrap ${CHIP[o.estado]}`}
      >
        {lugar}
      </span>
      {o.por_que_fuera && (
        <p
          className="text-xs text-gray-600 line-clamp-2"
          title={o.por_que_fuera}
        >
          {o.por_que_fuera}
        </p>
      )}
      {p && p.puntaje !== null && (
        <p className="mt-1 text-xs text-gray-500">
          Pronóstico {enNumero(p.puntaje)}
          {p.cumple_bases === "no" ? ", fuera de bases" : ""}
        </p>
      )}
    </div>
  );
}

/** Lo que puso la comisión en cada criterio y, debajo en chico, lo que
 *  había pronosticado la IA; en ámbar donde no coincide. */
function TablaDePuntos({
  linea,
  oferentes,
}: {
  readonly linea: LineaDelActa;
  readonly oferentes: readonly OferenteDelActa[];
}) {
  const celda = "py-1.5 px-2 text-right whitespace-nowrap align-top";
  const hayIA = oferentes.some((o) => o.pronostico);
  return (
    <div className="overflow-x-auto">
      {hayIA && (
        <p className="mb-1 text-xs text-gray-500">
          Grande, la comisión; chico, la IA;{" "}
          <span className="text-amber-700">en ámbar, donde la IA erró</span>.
        </p>
      )}
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-gray-200 text-xs text-gray-500">
            <th className="py-1.5 pr-3 text-left font-semibold">
              {hayIA ? "Acta contra pronóstico" : "Puntos de la comisión"}
            </th>
            {oferentes.map((o) => (
              <th
                key={o.nombre}
                title={o.nombre}
                className={`${celda} max-w-40 truncate font-semibold ${o.es_tuya ? "text-blue-700" : ""}`}
              >
                {o.es_tuya ? "Tú" : o.nombre}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {linea.criterios.map((c, i) => (
            <tr key={c.nombre}>
              <td className="py-1.5 pr-3 text-gray-700">
                {c.nombre}{" "}
                {c.maximo !== null && (
                  <span className="text-xs text-gray-400 whitespace-nowrap">
                    de {enNumero(c.maximo)}
                  </span>
                )}
              </td>
              {oferentes.map((o) => {
                const acta = o.puntos[i] ?? null;
                const ia = o.pronostico?.puntos?.[i];
                return (
                  <td
                    key={o.nombre}
                    className={`${celda} ${
                      // Donde perdió puntos, a la vista.
                      c.maximo !== null && acta !== null && acta < c.maximo
                        ? "font-semibold text-amber-700"
                        : "text-gray-900"
                    }`}
                  >
                    {enNumero(acta)}
                    {ia !== undefined && ia !== null && (
                      <DeLaIA erro={distintos(acta, ia)}>
                        IA {enNumero(ia)}
                      </DeLaIA>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
          <tr className="font-semibold text-gray-900">
            <td className="py-1.5 pr-3">Puntaje final</td>
            {oferentes.map((o) => {
              const ia = o.pronostico?.puntaje ?? null;
              return (
                <td key={o.nombre} className={celda}>
                  {enNumero(o.total)}
                  {ia !== null && (
                    <DeLaIA erro={distintos(o.total, ia)}>
                      IA {enNumero(ia)}
                    </DeLaIA>
                  )}
                </td>
              );
            })}
          </tr>
          {hayIA && (
            <tr>
              <td className="py-1.5 pr-3 text-gray-700">Fuera de bases</td>
              {oferentes.map((o) => {
                const acta = o.estado === "fuera" ? "Sí" : "No";
                const cumple = o.pronostico?.cumple_bases ?? null;
                const ia = cumple ? FUERA_SEGUN_LA_IA[cumple] : null;
                return (
                  <td key={o.nombre} className={`${celda} text-gray-900`}>
                    {acta}
                    {ia && (
                      <DeLaIA erro={ia !== acta}>IA {ia.toLowerCase()}</DeLaIA>
                    )}
                  </td>
                );
              })}
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

function DeLaIA({
  erro,
  children,
}: {
  readonly erro: boolean;
  readonly children: ReactNode;
}) {
  return (
    <span
      className={`block text-xs font-normal ${erro ? "text-amber-700" : "text-gray-400"}`}
    >
      {children}
    </span>
  );
}
