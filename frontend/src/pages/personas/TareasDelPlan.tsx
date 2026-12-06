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
import { LineasDeTareas, ListaDeTareas } from "./ListaDeTareas";
import ListaDeNotas from "../../components/ListaDeNotas";
import {
  aNotas,
  conNota,
  sinNota,
  TOPE_NOTA_DEL_DIA,
  TOPE_TAREA,
  tareasLimpias,
} from "./tareasEnLineas";
import { claveDeTareas, type EnVivo } from "./planDelDia";

// LAS TAREAS DEL PLAN DEL DÍA (Felipe, 05-12-2026, doc 10 §21)
//
// «Una vez que está confirmada toda la gente, abajo se empiezan a asignar
// las tareas. La mejor parte donde ponerlo es ahí donde aparece el detalle
// del día.» NUNCA en la casilla donde se confirma horario y monto: es otra
// etapa del proceso (el 28/29-11 se probó ahí y se retiró).
//
// - Tarea AM y Tarea PM por persona y día (dos turnos el mismo día = las
//   mismas tareas), y el recuadro «Notas del día»: la pieza de notas de la
//   ficha de cocina (Felipe, 05-12-2026: solo las notas; las tareas AM/PM
//   quedan como estaban, con su lista «•»).
// - Cada casilla es una lista de puntos (ListaDeTareas): Enter agrega una
//   tarea, letra 9 y un tope de caracteres por línea; la fila entera crece
//   con la casilla más larga, todo alineado arriba (Felipe, 05-12-2026).
// - Se guarda al salir de la casilla, sin botón. La casilla tiene ancho
//   fijo y al guardar solo cambia el color del borde.
// - En la hoja impresa sale lo escrito; lo vacío sale en blanco para
//   escribir a mano, como antes.
// - Las edita quien tiene el permiso de Personal; el resto las ve.
// - Un día liquidado se sigue pudiendo anotar: las tareas no tocan plata.

// - En vivo (06-12-2026, doc 10 §23): lo que otro escribe se ve letra por
//   letra, y la casilla donde está escribiendo lleva su nombre y queda
//   quieta hasta que salga (planEnVivo.ts). Sin canal, todo igual que antes.

interface Plan {
  readonly dia: string;
  readonly puedeEditar: boolean;
  readonly vivo?: EnVivo;
}
const ContextoDelPlan = createContext<Plan | null>(null);
export const PlanDelDiaProvider = ContextoDelPlan.Provider;

function useTareasDelDia(dia: string) {
  return useQuery({
    queryKey: claveDeTareas(dia),
    queryFn: () => getTareasDelDia(dia),
  });
}

const limpio = tareasLimpias;

type Turno = "AM" | "PM";

/** Escape: vuelve a lo guardado y sale de la casilla. */
const deshacer = (poner: (v: string) => void, original: string) => {
  poner(original);
  setTimeout(() => (document.activeElement as HTMLElement | null)?.blur());
};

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
  // La casilla donde estás escribiendo (null = en ninguna).
  const [miTurno, setMiTurno] = useState<Turno | null>(null);
  const [aviso, avisar] = useAviso();

  // Lo guardado manda en la casilla donde no estás escribiendo (la misma
  // persona puede estar en dos filas: lo que se escribe en una aparece en
  // la otra; y en vivo, lo que guardó otro en la casilla del lado).
  useEffect(() => {
    if (miTurno !== "AM") setAm(am0);
    if (miTurno !== "PM") setPm(pm0);
  }, [am0, pm0, miTurno]);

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
    onSuccess: () => {
      avisar("guardado");
      plan.vivo?.guardado(String(personId));
    },
    // Si falla, se vuelve a leer lo guardado (no una foto vieja, que
    // borraría lo que otras filas ya guardaron).
    onError: (e: unknown) => {
      void qc.invalidateQueries({ queryKey: claveDeTareas(plan.dia) });
      avisar("error");
      toast.error(`No se guardaron las tareas: ${humanizeApiError(e)}`);
    },
  });

  // Al salir se guarda SOLO la casilla que escribiste; la otra va con lo
  // último guardado (en vivo, otro puede haberla cambiado mientras tanto).
  const alSalir = (turno: Turno) => {
    setMiTurno(null);
    plan.vivo?.enfocar(null);
    const t = {
      tareas_am: limpio(turno === "AM" ? am : am0),
      tareas_pm: limpio(turno === "PM" ? pm : pm0),
    };
    if (t.tareas_am !== limpio(am0) || t.tareas_pm !== limpio(pm0))
      guardar.mutate(t);
  };

  const casilla = (
    turno: Turno,
    valor: string,
    poner: (v: string) => void,
    original: string,
  ) => (
    <td data-celda-tarea className="py-1 pl-3 align-top">
      {otroEn(turno) ? (
        // Otro está escribiendo aquí: se ve su texto en vivo, con su
        // nombre, y la casilla queda quieta hasta que salga.
        <div data-no-imprimir className="min-w-[180px]">
          <span
            data-escribiendo
            className="mb-0.5 inline-block whitespace-nowrap rounded-full bg-amber-100 px-1.5 text-[10px] font-medium text-amber-800"
          >
            ✎ {otroEn(turno)!.nombre} escribiendo…
          </span>
          <span className="block rounded-md border border-amber-300 bg-amber-50/40 px-1.5 py-0.5 text-[12px] leading-[1.35] text-gray-900">
            {valor.trim() ? <LineasDeTareas valor={valor} /> : "\u00a0"}
          </span>
        </div>
      ) : plan.puedeEditar ? (
        // El envoltorio lleva la marca: imprimirHoja cambia el campo por
        // su texto ANTES de quitar lo marcado, y la marca del campo se iría.
        <div data-no-imprimir>
          <ListaDeTareas
            valor={valor}
            tope={TOPE_TAREA}
            largoMax={500}
            etiqueta={`Tarea ${turno}`}
            placeholder={`Tarea ${turno}`}
            alEnfocar={() => {
              setMiTurno(turno);
              plan.vivo?.enfocar(celda(turno));
            }}
            alCambiar={(v) => {
              poner(v);
              plan.vivo?.teclear(celda(turno), v);
            }}
            alSalir={() => alSalir(turno)}
            alEscape={() => {
              deshacer(poner, original);
              plan.vivo?.teclear(celda(turno), original);
            }}
            className={`rounded-md border ${BORDE[aviso]} px-1.5 py-0.5 text-gray-900 placeholder:text-gray-300 focus:border-blue-400 focus:outline-none transition-colors`}
          />
        </div>
      ) : (
        <span
          data-no-imprimir
          className={`block min-w-[180px] text-[12px] leading-[1.35] ${valor.trim() ? "text-gray-900" : "text-gray-300"}`}
        >
          {valor.trim() ? <LineasDeTareas valor={valor} /> : "—"}
        </span>
      )}
      {/* En la hoja, lo escrito con sus puntos; vacío queda en blanco
          para el lápiz. */}
      <span
        data-solo-hoja
        className="hidden text-[12px] leading-[1.35] text-gray-900"
      >
        <LineasDeTareas valor={valor} />
      </span>
    </td>
  );

  // En vivo: lo que el otro va escribiendo se ve mientras no estés tú en
  // esa casilla; al guardar él, se relee lo guardado.
  const celda = (turno: Turno) => `${String(personId)}:${turno}`;
  const otroEn = (turno: Turno) =>
    miTurno === turno ? undefined : plan.vivo?.ocupadas[celda(turno)];
  const visto = (turno: Turno, propio: string) =>
    miTurno === turno ? propio : (plan.vivo?.textos[celda(turno)] ?? propio);

  return (
    <>
      {casilla("AM", visto("AM", am), setAm, am0)}
      {casilla("PM", visto("PM", pm), setPm, pm0)}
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
    onSuccess: () => plan?.vivo?.guardado("notas"),
    onError: (e: unknown) => {
      void qc.invalidateQueries({ queryKey: claveDeTareas(dia) });
      toast.error(`No se guardaron las notas: ${humanizeApiError(e)}`);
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
        compacta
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

/** Junto al título: quién más tiene abierto este día, en vivo. */
export function PresentesEnVivo() {
  const nombres = useContext(ContextoDelPlan)?.vivo?.presentes ?? [];
  if (nombres.length === 0) return null;
  return (
    <span
      data-no-imprimir
      className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700"
    >
      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
      En vivo con {[...new Set(nombres)].join(", ")}
    </span>
  );
}
