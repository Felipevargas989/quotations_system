import { createContext, useContext, useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "../../components/toast/Toast";
import {
  getTareasDelDia,
  guardarTareasDeLaPersona,
  guardarTareasGenerales,
  type TareasDelDia,
} from "../../services/tareas-del-dia.service";
import { humanizeApiError } from "../../utils/apiErrors";

// LAS TAREAS DEL PLAN DEL DÍA (Felipe, 05-12-2026, doc 10 §21)
//
// «Una vez que está confirmada toda la gente, abajo se empiezan a asignar
// las tareas. La mejor parte donde ponerlo es ahí donde aparece el detalle
// del día.» NUNCA en la casilla donde se confirma horario y monto: es otra
// etapa del proceso (el 28/29-11 se probó ahí y se retiró).
//
// - Tarea AM y Tarea PM por persona y día (dos turnos el mismo día = las
//   mismas tareas), y el recuadro «Tareas generales del día».
// - Se guarda al salir de la casilla (o con Enter), sin botón. La casilla
//   tiene ancho fijo y al guardar solo cambia el color del borde: nada
//   salta de lugar.
// - En la hoja impresa sale lo escrito; lo vacío sale en blanco para
//   escribir a mano, como antes.
// - Las edita quien tiene el permiso de Personal; el resto las ve.
// - Un día liquidado se sigue pudiendo anotar: las tareas no tocan plata.

const claveDeTareas = (dia: string) =>
  ["people", "tareas-del-dia", dia] as const;

interface Plan {
  readonly dia: string;
  readonly puedeEditar: boolean;
}
const ContextoDelPlan = createContext<Plan | null>(null);
export const PlanDelDiaProvider = ContextoDelPlan.Provider;

function useTareasDelDia(dia: string) {
  return useQuery({
    queryKey: claveDeTareas(dia),
    queryFn: () => getTareasDelDia(dia),
  });
}

const limpio = (t: string) => t.trim() || null;

/** El borde de la casilla: gris; verde un momento al guardar; rojo si falló. */
type Aviso = "nada" | "guardado" | "error";
const BORDE: Record<Aviso, string> = {
  nada: "border-gray-200",
  guardado: "border-emerald-400",
  error: "border-red-400",
};

function useAviso() {
  const [aviso, setAviso] = useState<Aviso>("nada");
  const reloj = useRef<number>();
  const avisar = (a: Aviso) => {
    setAviso(a);
    window.clearTimeout(reloj.current);
    if (a === "guardado")
      reloj.current = window.setTimeout(() => setAviso("nada"), 1200);
  };
  useEffect(() => () => window.clearTimeout(reloj.current), []);
  return [aviso, avisar] as const;
}

/** Las dos celdas de una fila: Tarea AM y Tarea PM de esa persona. La silla
 *  vacía lleva las dos celdas en blanco (no es nadie todavía). */
export function CeldasDeTareas({
  personId,
}: {
  readonly personId: number | null;
}) {
  const plan = useContext(ContextoDelPlan);
  if (!plan || personId == null)
    return (
      <>
        <td data-celda-tarea className="py-1 pl-3" />
        <td data-celda-tarea className="py-1 pl-3" />
      </>
    );
  return <CeldasDeLaPersona plan={plan} personId={personId} />;
}

function CeldasDeLaPersona({
  plan,
  personId,
}: {
  readonly plan: Plan;
  readonly personId: number;
}) {
  const qc = useQueryClient();
  const { data } = useTareasDelDia(plan.dia);
  const guardadas = data?.personas.find((t) => t.person_id === personId);
  const am0 = guardadas?.tareas_am ?? "";
  const pm0 = guardadas?.tareas_pm ?? "";
  const [am, setAm] = useState(am0);
  const [pm, setPm] = useState(pm0);
  const [escribiendo, setEscribiendo] = useState(false);
  const [aviso, avisar] = useAviso();

  // Lo guardado manda mientras no se esté escribiendo (la misma persona
  // puede estar en dos filas: lo que se escribe en una aparece en la otra).
  useEffect(() => {
    if (!escribiendo) {
      setAm(am0);
      setPm(pm0);
    }
  }, [am0, pm0, escribiendo]);

  const guardar = useMutation({
    // En fila, de a uno por persona: dos guardados seguidos (AM y luego PM)
    // nunca llegan al motor al revés (lo pilló la prueba del laboratorio).
    scope: { id: `tareas-${plan.dia}-${String(personId)}` },
    mutationFn: (t: { tareas_am: string | null; tareas_pm: string | null }) =>
      guardarTareasDeLaPersona(plan.dia, personId, t),
    onMutate: (t) => {
      qc.setQueryData<TareasDelDia>(claveDeTareas(plan.dia), (d) => ({
        generales: d?.generales ?? null,
        personas: [
          ...(d?.personas ?? []).filter((x) => x.person_id !== personId),
          ...(t.tareas_am || t.tareas_pm
            ? [{ person_id: personId, ...t }]
            : []),
        ],
      }));
    },
    onSuccess: () => avisar("guardado"),
    // Si falla, se vuelve a leer lo guardado (no una foto vieja, que
    // borraría lo que otras filas ya guardaron).
    onError: (e: unknown) => {
      void qc.invalidateQueries({ queryKey: claveDeTareas(plan.dia) });
      avisar("error");
      toast.error(`No se guardaron las tareas: ${humanizeApiError(e)}`);
    },
  });

  const alSalir = () => {
    setEscribiendo(false);
    const t = { tareas_am: limpio(am), tareas_pm: limpio(pm) };
    if (t.tareas_am !== limpio(am0) || t.tareas_pm !== limpio(pm0))
      guardar.mutate(t);
  };

  const casilla = (
    turno: "AM" | "PM",
    valor: string,
    poner: (v: string) => void,
    original: string,
  ) => (
    <td data-celda-tarea className="py-1 pl-3 align-top">
      {plan.puedeEditar ? (
        // El envoltorio lleva la marca: imprimirHoja cambia el campo por
        // su texto ANTES de quitar lo marcado, y la marca del campo se iría.
        <div data-no-imprimir>
          <input
            type="text"
            value={valor}
            maxLength={500}
            aria-label={`Tarea ${turno}`}
            placeholder={`Tarea ${turno}`}
            onFocus={() => setEscribiendo(true)}
            onChange={(e) => poner(e.target.value)}
            onBlur={alSalir}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
              if (e.key === "Escape") {
                poner(original);
                setTimeout(() => (e.target as HTMLInputElement).blur());
              }
            }}
            className={`w-full rounded-md border ${BORDE[aviso]} px-2 py-0.5 text-sm text-gray-900 placeholder:text-gray-300 focus:border-blue-400 focus:outline-none transition-colors`}
          />
        </div>
      ) : (
        <span
          data-no-imprimir
          className={`block truncate ${valor ? "text-gray-900" : "text-gray-300"}`}
          title={valor || undefined}
        >
          {valor || "—"}
        </span>
      )}
      {/* En la hoja, lo escrito; vacío queda en blanco para el lápiz. */}
      <span data-solo-hoja className="hidden whitespace-pre-wrap text-gray-900">
        {valor.trim()}
      </span>
    </td>
  );

  return (
    <>
      {casilla("AM", am, setAm, am0)}
      {casilla("PM", pm, setPm, pm0)}
    </>
  );
}

/** El recuadro «Tareas generales del día», bajo el Total del día. */
export function TareasGeneralesDelDia() {
  const plan = useContext(ContextoDelPlan);
  const qc = useQueryClient();
  const dia = plan?.dia ?? "";
  const { data } = useTareasDelDia(dia);
  const guardadas = data?.generales ?? "";
  const [texto, setTexto] = useState(guardadas);
  const [escribiendo, setEscribiendo] = useState(false);
  const [aviso, avisar] = useAviso();

  useEffect(() => {
    if (!escribiendo) setTexto(guardadas);
  }, [guardadas, escribiendo]);

  const guardar = useMutation({
    scope: { id: `tareas-generales-${dia}` },
    mutationFn: (t: string | null) => guardarTareasGenerales(dia, t),
    onMutate: (t) => {
      qc.setQueryData<TareasDelDia>(claveDeTareas(dia), (d) => ({
        personas: d?.personas ?? [],
        generales: t,
      }));
    },
    onSuccess: () => avisar("guardado"),
    onError: (e: unknown) => {
      void qc.invalidateQueries({ queryKey: claveDeTareas(dia) });
      avisar("error");
      toast.error(`No se guardaron las tareas: ${humanizeApiError(e)}`);
    },
  });

  if (!plan) return null;
  return (
    <section data-tareas-generales>
      <h3
        data-titulo-hoja
        className="text-sm font-semibold text-gray-900 mb-1.5"
      >
        Tareas generales del día
      </h3>
      {plan.puedeEditar ? (
        <div data-no-imprimir>
          <textarea
            value={texto}
            rows={4}
            maxLength={4000}
            aria-label="Tareas generales del día"
            placeholder="Lo que tiene que hacer el equipo ese día: «sacar las mesas del galpón», «llegan a las 11, el bus atrás»…"
            onFocus={() => setEscribiendo(true)}
            onChange={(e) => setTexto(e.target.value)}
            onBlur={() => {
              setEscribiendo(false);
              const t = limpio(texto);
              if (t !== limpio(guardadas)) guardar.mutate(t);
            }}
            className={`w-full resize-none rounded-lg border ${BORDE[aviso]} px-3 py-2 text-sm text-gray-900 placeholder:text-gray-300 focus:border-blue-400 focus:outline-none transition-colors`}
          />
        </div>
      ) : (
        <p
          data-no-imprimir
          className={`min-h-[5.5rem] rounded-lg border border-gray-200 px-3 py-2 text-sm whitespace-pre-wrap ${texto ? "text-gray-900" : "text-gray-400"}`}
        >
          {texto || "Sin tareas generales."}
        </p>
      )}
      {/* En la hoja: lo escrito, o un recuadro en blanco para el lápiz. */}
      <div
        data-solo-hoja
        className="hidden min-h-[7rem] rounded border border-gray-400 px-3 py-2 text-sm whitespace-pre-wrap text-gray-900"
      >
        {texto.trim()}
      </div>
    </section>
  );
}
