import type { Asignacion } from "../../types/people.types";
import type { updateStaff } from "../../services/people.service";

/**
 * LAS TAREAS DE LA JORNADA, MAÑANA Y TARDE (Felipe, 28-11-2026;
 * migración 218): «si escribo, se imprima; si no escribo, lo pongo a
 * mano». Dos cajas de texto libre bajo el horario de cada persona en la
 * casilla. Se guardan al salir de la caja (no en cada letra) y salen en
 * la hoja impresa del día; vacías, la hoja deja el espacio en blanco.
 */
export default function TareasDeLaJornada({
  asignacion: a,
  onCambiar,
}: {
  readonly asignacion: Asignacion;
  readonly onCambiar: (id: number, cambios: Parameters<typeof updateStaff>[1]) => void;
}) {
  const caja = (campo: "tareas_am" | "tareas_pm", rotulo: string, ayuda: string) => {
    const actual = a[campo] ?? "";
    return (
      <label className="flex items-center gap-1.5 min-w-0 flex-1">
        <span className="text-gray-400 shrink-0">{rotulo}</span>
        <input
          // Si el valor cambia desde otro lado (otro día elegido, otra
          // pestaña), la caja se rehace con lo guardado.
          key={`${String(a.id)}-${actual}`}
          type="text"
          defaultValue={actual}
          maxLength={300}
          placeholder={ayuda}
          aria-label={`${rotulo} de ${a.people?.name ?? "la persona"}`}
          onBlur={(e) => {
            const nuevo = e.currentTarget.value.trim();
            if (nuevo === actual.trim()) return;
            onCambiar(a.id, { [campo]: nuevo === "" ? null : nuevo });
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
          className="min-w-0 flex-1 border border-gray-300 rounded-md px-2 py-1 text-xs text-gray-800 placeholder:text-gray-300"
        />
      </label>
    );
  };
  return (
    <div className="flex items-center gap-3 text-xs">
      {caja("tareas_am", "AM", "Tareas de la mañana")}
      {caja("tareas_pm", "PM", "Tareas de la tarde")}
    </div>
  );
}
