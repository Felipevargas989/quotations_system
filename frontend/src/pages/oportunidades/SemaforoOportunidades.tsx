import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Sparkles } from "lucide-react";
import { useState } from "react";
import ConfirmInline from "../../components/ConfirmInline";
import { toast } from "../../components/toast/Toast";
import {
  type Color,
  decidirLeccion,
  type ElSemaforo,
  getElSemaforo,
  type LeccionDelSemaforo,
  proponerLecciones,
  type SemanaMedida,
} from "../../services/semaforo.service";
import { humanizeApiError } from "../../utils/apiErrors";
import { textoDeCosto } from "./oportunidades.utils";
import Plegable from "./Plegable";
import { aciertoDelVerde, diaCorto } from "./semaforo.utils";

// EL SEMÁFORO QUE APRENDE (decisión 161 del doc 17; pasos 3 y 4 de la 113).
// Felipe, 29-10: «que verde sea realmente lo que sea verde, amarillo, y que
// rojo sea lo de baja probabilidad». Arriba, las lecciones que la IA propone
// una vez por semana mirando lo que hiciste con cada color: solo las que
// apruebes cambian los colores (nada se deja de mostrar). Abajo, la
// medición: cada semana, lo que se descartó, se estudió y se postuló de cada
// color, y cuántas de las verdes que tocaste terminaron descartadas.

const CLAVE = ["oportunidades", "semaforo"];

const COLORES: ReadonlyArray<{ color: Color; titulo: string; clase: string }> =
  [
    { color: "verde", titulo: "Verdes", clase: "text-emerald-700" },
    { color: "amarillo", titulo: "Amarillas", clase: "text-amber-700" },
    { color: "rojo", titulo: "Rojas", clase: "text-red-700" },
  ];

export default function SemaforoOportunidades() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: CLAVE,
    queryFn: getElSemaforo,
    // Mientras la IA mira las decisiones, se pregunta seguido.
    refetchInterval: (q) =>
      (q.state.data as ElSemaforo | undefined)?.corrida?.estado === "corriendo"
        ? 5000
        : false,
  });

  const proponer = useMutation({
    mutationFn: proponerLecciones,
    onSuccess: () => {
      toast.success("La IA está mirando tus decisiones de las últimas semanas");
      setTimeout(() => void qc.invalidateQueries({ queryKey: CLAVE }), 1500);
    },
    onError: (e) => toast.error(humanizeApiError(e)),
  });

  if (isLoading || !data) {
    return <p className="text-sm text-gray-500">Cargando el semáforo…</p>;
  }

  const propuestas = data.lecciones.filter((l) => l.estado === "propuesta");
  const aprobadas = data.lecciones.filter((l) => l.estado === "aprobada");
  const descartadas = data.lecciones.filter(
    (l) => l.estado === "rechazada" || l.estado === "retirada",
  );
  const c = data.corrida;

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-gray-900">
              Lecciones de la semana
            </h2>
            <p className="text-xs text-gray-500">
              La IA las propone los lunes mirando lo que hiciste con cada color.
              Solo las que apruebes cambian los colores; nada se deja de
              mostrar.
            </p>
            {c && <LineaDeLaPasada corrida={c} />}
          </div>
          {data.puede_proponer && (
            <button
              type="button"
              onClick={() => proponer.mutate()}
              disabled={proponer.isPending}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-semibold rounded-md bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-60"
            >
              <Sparkles size={15} />
              Proponer las de esta semana
            </button>
          )}
        </div>

        {propuestas.length === 0 ? (
          <p className="text-sm text-gray-500 bg-gray-50 rounded-md px-3 py-2">
            No hay lecciones por decidir.
          </p>
        ) : (
          <div className="space-y-3">
            {propuestas.map((l) => (
              <TarjetaDeLeccion key={l.id} leccion={l} />
            ))}
          </div>
        )}

        {aprobadas.length > 0 && (
          <Plegable titulo={`Aprobadas (${aprobadas.length})`} abierto>
            <div className="space-y-2">
              {aprobadas.map((l) => (
                <TarjetaDeLeccion key={l.id} leccion={l} />
              ))}
            </div>
          </Plegable>
        )}
        {descartadas.length > 0 && (
          <Plegable titulo={`Rechazadas o retiradas (${descartadas.length})`}>
            <div className="space-y-2">
              {descartadas.map((l) => (
                <TarjetaDeLeccion key={l.id} leccion={l} />
              ))}
            </div>
          </Plegable>
        )}
      </section>

      <Medicion semanas={data.semanas} />
    </div>
  );
}

function LineaDeLaPasada({
  corrida: c,
}: {
  readonly corrida: NonNullable<ElSemaforo["corrida"]>;
}) {
  if (c.estado === "corriendo") {
    return (
      <p className="mt-1 text-xs text-blue-700">
        La IA está mirando las decisiones…
      </p>
    );
  }
  if (c.estado === "error") {
    return (
      <p className="mt-1 text-xs text-red-700">
        La pasada de la semana del {diaCorto(c.semana)} no resultó: {c.error}
      </p>
    );
  }
  const costo = c.costo_usd == null ? null : Number(c.costo_usd);
  return (
    <p className="mt-1 text-xs text-gray-500">
      Última pasada: semana del {diaCorto(c.semana)} · leyó {c.decisiones ?? 0}{" "}
      decisiones · {c.propuestas ?? 0}{" "}
      {c.propuestas === 1 ? "lección" : "lecciones"}
      {costo ? ` · ${textoDeCosto(costo)}` : ""}
    </p>
  );
}

const TONO: Record<LeccionDelSemaforo["estado"], string> = {
  propuesta: "border-amber-200 bg-amber-50/50",
  aprobada: "border-emerald-200 bg-emerald-50/50",
  rechazada: "border-gray-200 bg-gray-50 text-gray-500",
  retirada: "border-gray-200 bg-gray-50 text-gray-500",
};

function TarjetaDeLeccion({
  leccion: l,
}: {
  readonly leccion: LeccionDelSemaforo;
}) {
  const qc = useQueryClient();
  const [retirando, setRetirando] = useState(false);
  const decidir = useMutation({
    mutationFn: (estado: "aprobada" | "rechazada" | "retirada") =>
      decidirLeccion(l.id, estado),
    onSuccess: (_, estado) => {
      toast.success(
        estado === "aprobada"
          ? "Aprobada: el semáforo la usa desde la próxima pasada del radar"
          : estado === "retirada"
            ? "Retirada: el semáforo deja de usarla"
            : "Rechazada",
      );
      setRetirando(false);
      void qc.invalidateQueries({ queryKey: CLAVE });
    },
    onError: (e) => toast.error(humanizeApiError(e)),
  });
  const Flecha = l.efecto === "sube" ? ArrowUp : ArrowDown;
  return (
    <div className={`border rounded-lg p-3 ${TONO[l.estado]}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-sm font-semibold text-gray-900">{l.texto}</p>
          <p className="text-xs text-gray-600">Por qué: {l.porque}</p>
          <p className="text-xs text-gray-400">
            <span
              className={`inline-flex items-center gap-0.5 mr-2 font-semibold ${
                l.efecto === "sube" ? "text-emerald-700" : "text-red-700"
              }`}
            >
              <Flecha size={12} />
              {l.efecto === "sube" ? "Sube el color" : "Baja el color"}
            </span>
            Casos: {l.casos.join(" · ")}
          </p>
        </div>
        {l.estado === "propuesta" && (
          <div className="flex gap-2 shrink-0">
            <button
              type="button"
              disabled={decidir.isPending}
              onClick={() => decidir.mutate("aprobada")}
              className="px-3 py-1 text-xs font-semibold rounded-md bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              Aprobar
            </button>
            <button
              type="button"
              disabled={decidir.isPending}
              onClick={() => decidir.mutate("rechazada")}
              className="px-3 py-1 text-xs font-semibold rounded-md border border-gray-300 text-gray-600 hover:bg-gray-50 disabled:opacity-60"
            >
              Rechazar
            </button>
          </div>
        )}
        {l.estado === "aprobada" &&
          (retirando ? (
            <ConfirmInline
              question="¿Retirarla? El semáforo deja de usarla."
              yesLabel="Retirar"
              onYes={() => decidir.mutate("retirada")}
              onNo={() => setRetirando(false)}
              busy={decidir.isPending}
            />
          ) : (
            <button
              type="button"
              onClick={() => setRetirando(true)}
              className="px-3 py-1 text-xs font-semibold rounded-md border border-gray-300 text-gray-600 hover:bg-gray-50 shrink-0"
            >
              Retirar
            </button>
          ))}
      </div>
    </div>
  );
}

function Medicion({ semanas }: { readonly semanas: SemanaMedida[] }) {
  const celda = "px-2 py-1.5 text-center tabular-nums whitespace-nowrap";
  return (
    <section className="space-y-2">
      <div>
        <h2 className="text-base font-bold text-gray-900">
          ¿Acierta el semáforo?
        </h2>
        <p className="text-xs text-gray-500">
          Cada semana, lo que hiciste con cada color (el que tenía al decidir).
          A la derecha, de las verdes que tocaste, cuántas descartaste: mientras
          más bajo, mejor acierta el verde.
        </p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs border border-gray-200">
          <thead className="bg-gray-50 text-gray-600">
            <tr>
              <th className="px-2 py-1.5 text-left" rowSpan={2}>
                Semana
              </th>
              {COLORES.map((c) => (
                <th
                  key={c.color}
                  colSpan={3}
                  className={`px-2 py-1.5 border-l border-gray-200 ${c.clase}`}
                >
                  {c.titulo}
                </th>
              ))}
              <th className="px-2 py-1.5 border-l border-gray-200" rowSpan={2}>
                Verdes descartadas
              </th>
            </tr>
            <tr className="text-[11px]">
              {COLORES.map((c) => (
                <FilaDeTitulos key={c.color} />
              ))}
            </tr>
          </thead>
          <tbody>
            {semanas.map((s) => {
              const acierto = aciertoDelVerde(s);
              return (
                <tr key={s.desde} className="border-t border-gray-100">
                  <td className="px-2 py-1.5 whitespace-nowrap text-gray-700">
                    {diaCorto(s.desde)} al {diaCorto(s.hasta)}
                  </td>
                  {COLORES.map(({ color }) => {
                    const x = s.colores[color];
                    return [
                      <td
                        key={`${color}-d`}
                        className={`${celda} border-l border-gray-100`}
                      >
                        {x.descartadas || "·"}
                      </td>,
                      <td key={`${color}-e`} className={celda}>
                        {x.estudiadas || "·"}
                      </td>,
                      <td key={`${color}-p`} className={celda}>
                        {x.postuladas || "·"}
                      </td>,
                    ];
                  })}
                  <td className={`${celda} border-l border-gray-100`}>
                    {acierto ? (
                      <span className="inline-flex items-center gap-2">
                        <span className="inline-block w-14 h-1.5 rounded-full bg-gray-100 overflow-hidden">
                          <span
                            className="block h-full bg-red-400"
                            style={{
                              width: `${Math.round(acierto.parte * 100)}%`,
                            }}
                          />
                        </span>
                        <span className={`px-2 rounded-full ${acierto.clase}`}>
                          {acierto.texto}
                        </span>
                      </span>
                    ) : (
                      <span className="text-gray-300">—</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-[11px] text-gray-400">
        Desc. = descartadas · Estud. = con las bases traídas o analizadas ·
        Post. = postuladas.
      </p>
    </section>
  );
}

function FilaDeTitulos() {
  return (
    <>
      <th className="px-2 py-1 border-l border-gray-200 font-medium">Desc.</th>
      <th className="px-2 py-1 font-medium">Estud.</th>
      <th className="px-2 py-1 font-medium">Post.</th>
    </>
  );
}
