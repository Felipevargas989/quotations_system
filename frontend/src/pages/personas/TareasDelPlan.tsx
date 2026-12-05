import { createContext, useContext } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "../../components/toast/Toast";
import {
  getTareasDelDia,
  guardarTareasDeLaPersona,
  guardarTareasGenerales,
  type TareasDelDia,
} from "../../services/tareas-del-dia.service";
import { humanizeApiError } from "../../utils/apiErrors";
import ListaDeNotas from "../../components/ListaDeNotas";
import {
  ANCHO_TAREA,
  aNotas,
  conNota,
  LINEAS_POR_TAREA,
  sinNota,
  TOPE_NOTA_DEL_DIA,
  TOPE_TAREA,
} from "./tareasEnLineas";

// LAS TAREAS DEL PLAN DEL DÍA (Felipe, 05-12-2026, doc 10 §21)
//
// «Una vez que está confirmada toda la gente, abajo se empiezan a asignar
// las tareas. La mejor parte donde ponerlo es ahí donde aparece el detalle
// del día.» NUNCA en la casilla donde se confirma horario y monto: es otra
// etapa del proceso (el 28/29-11 se probó ahí y se retiró).
//
// - Tarea AM y Tarea PM por persona y día (dos turnos el mismo día = las
//   mismas tareas), y el recuadro «Notas del día».
// - Las dos con la pieza de notas de la ficha de cocina (ListaDeNotas):
//   cada tarea o nota con su cuadradito ■ y su «x»; Enter agrega otra y
//   guarda al tiro. Letra de 12 px (la de los títulos de columna).
// - Cada tarea AM/PM: texto de ancho fijo (150 px, igual en pantalla y en
//   la hoja), máximo 2 líneas y 48 caracteres (doc 10 §21). La fila crece
//   con la celda más larga, todo alineado arriba.
// - En la hoja impresa sale lo escrito con su cuadradito; lo vacío sale en
//   blanco para escribir a mano, como antes.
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

/** Guardar de a uno por persona (o por las notas del día): dos cambios
 *  seguidos nunca llegan al motor al revés (lo pilló la prueba del lab). */
const avisoDeError = (e: unknown) =>
  toast.error(`No se guardaron las tareas: ${humanizeApiError(e)}`);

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
  const am = guardadas?.tareas_am ?? null;
  const pm = guardadas?.tareas_pm ?? null;

  const guardar = useMutation({
    scope: { id: `tareas-${plan.dia}-${String(personId)}` },
    mutationFn: (t: { tareas_am: string | null; tareas_pm: string | null }) =>
      guardarTareasDeLaPersona(plan.dia, personId, t),
    // Si falla, se vuelve a leer lo guardado (no una foto vieja, que
    // borraría lo que otras filas ya guardaron).
    onError: (e: unknown) => {
      void qc.invalidateQueries({ queryKey: claveDeTareas(plan.dia) });
      avisoDeError(e);
    },
  });

  const casilla = (turno: "AM" | "PM") => {
    const valor = turno === "AM" ? am : pm;
    // Lo nuevo se escribe primero en lo leído (al tiro, antes de que
    // llegue al motor): dos cambios seguidos parten de lo último.
    const poner = (cambio: (v: string | null) => string | null) => {
      const d = qc.getQueryData<TareasDelDia>(claveDeTareas(plan.dia));
      const fila = d?.personas.find((x) => x.person_id === personId);
      const ahora = {
        tareas_am: fila?.tareas_am ?? null,
        tareas_pm: fila?.tareas_pm ?? null,
      };
      const t =
        turno === "AM"
          ? { ...ahora, tareas_am: cambio(ahora.tareas_am) }
          : { ...ahora, tareas_pm: cambio(ahora.tareas_pm) };
      qc.setQueryData<TareasDelDia>(claveDeTareas(plan.dia), {
        generales: d?.generales ?? null,
        personas: [
          ...(d?.personas ?? []).filter((x) => x.person_id !== personId),
          ...(t.tareas_am || t.tareas_pm
            ? [{ person_id: personId, ...t }]
            : []),
        ],
      });
      guardar.mutate(t);
    };
    return (
      <td data-celda-tarea className="py-1 pl-3 align-top">
        <ListaDeNotas
          variante="celda"
          soloLectura={!plan.puedeEditar}
          notas={aNotas(valor)}
          alAgregar={(t) => (poner((v) => conNota(v, t)), true)}
          alQuitar={(i) => poner((v) => sinNota(v, Number(i)))}
          placeholder={`Agregar tarea ${turno}`}
          etiqueta={`Tarea ${turno}`}
          largoMax={TOPE_TAREA}
          maxLineas={LINEAS_POR_TAREA}
          anchoTexto={ANCHO_TAREA}
        />
        {!plan.puedeEditar && !valor && (
          <span data-no-imprimir className="text-[12px] text-gray-300">
            —
          </span>
        )}
      </td>
    );
  };

  return (
    <>
      {casilla("AM")}
      {casilla("PM")}
    </>
  );
}

/** El recuadro «Notas del día», bajo el Total del día: la misma pieza que
 *  «Notas del evento» de la ficha de cocina (Felipe, 05-12-2026: «esas
 *  notas, así mismo, notas del día, el mismo cuadro, el mismo agregar»). */
export function TareasGeneralesDelDia() {
  const plan = useContext(ContextoDelPlan);
  const qc = useQueryClient();
  const dia = plan?.dia ?? "";
  const { data } = useTareasDelDia(dia);
  const guardadas = data?.generales ?? null;

  const guardar = useMutation({
    scope: { id: `tareas-generales-${dia}` },
    mutationFn: (t: string | null) => guardarTareasGenerales(dia, t),
    onError: (e: unknown) => {
      void qc.invalidateQueries({ queryKey: claveDeTareas(dia) });
      avisoDeError(e);
    },
  });

  // Como en las tareas: lo nuevo se escribe primero en lo leído.
  const poner = (cambio: (v: string | null) => string | null) => {
    const d = qc.getQueryData<TareasDelDia>(claveDeTareas(dia));
    const t = cambio(d?.generales ?? null);
    qc.setQueryData<TareasDelDia>(claveDeTareas(dia), {
      personas: d?.personas ?? [],
      generales: t,
    });
    guardar.mutate(t);
  };

  if (!plan) return null;
  return (
    <section data-tareas-generales data-bloque-hoja className="space-y-2">
      <h5
        data-titulo-hoja
        className="text-xs font-bold uppercase tracking-wider text-gray-600"
      >
        Notas del día
      </h5>
      <ListaDeNotas
        variante="evento"
        soloLectura={!plan.puedeEditar}
        notas={aNotas(guardadas)}
        alAgregar={(t) => (poner((v) => conNota(v, t)), true)}
        alQuitar={(i) => poner((v) => sinNota(v, Number(i)))}
        largoMax={TOPE_NOTA_DEL_DIA}
        placeholder="Agregar nota (ej: revisar baños a las 15:00, llega proveedor de hielo…)"
        etiqueta="Agregar nota del día"
      />
      {!guardadas && (
        <>
          {!plan.puedeEditar && (
            <p data-no-imprimir className="text-sm text-gray-400">
              Sin notas del día.
            </p>
          )}
          {/* En la hoja, sin notas: un recuadro en blanco para el lápiz. */}
          <div
            data-solo-hoja
            className="hidden min-h-[7rem] rounded border border-gray-400"
          />
        </>
      )}
    </section>
  );
}
