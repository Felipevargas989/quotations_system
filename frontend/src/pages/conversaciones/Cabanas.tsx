import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  getCabanas,
  type EstadiaDelCliente,
  type ReservaDelChat,
} from "../../services/conversaciones.service";
import { formatFechaEvento } from "../../utils/dates";

const ESTADO: Record<string, [string, string]> = {
  pending: ["Sin confirmar", "bg-amber-100 text-amber-800"],
  confirmed: ["Confirmada", "bg-blue-100 text-blue-800"],
  checked_in: ["Está aquí", "bg-emerald-100 text-emerald-800"],
  checked_out: ["Se alojó", "bg-emerald-100 text-emerald-800"],
  cancelled: ["Cancelada", "bg-gray-100 text-gray-600"],
};
const A_LA_VISTA = 3;

const plural = (n: number, uno: string, varios: string) =>
  `${String(n)} ${n === 1 ? uno : varios}`;

const resumen = (filas: EstadiaDelCliente[]) => {
  const hechas = filas.filter((e) => e.estado === "checked_out");
  if (!hechas.length) return null;
  const noches = hechas.reduce((s, e) => s + e.noches, 0);
  return `Se alojó ${plural(hechas.length, "vez", "veces")} · ${plural(noches, "noche", "noches")}`;
};

/** Sus reservas de cabaña, leídas de Aloha (doc 28 §36). */
export default function Cabanas({
  chat,
  proxima,
}: {
  readonly chat: number;
  /** Ya está arriba, en «Próxima reserva». */
  readonly proxima?: Pick<ReservaDelChat, "cabana" | "llegada" | "salida">;
}) {
  const [todas, setTodas] = useState(false);
  const { data, isError, isPending } = useQuery({
    // Bajo la ficha: al cambiar de cliente se vuelve a leer.
    queryKey: ["cliente-del-chat", chat, "cabanas"],
    queryFn: () => getCabanas(chat),
    staleTime: 5 * 60_000,
    retry: false,
  });
  const repetida = data?.find(
    (e) =>
      e.estado !== "cancelled" &&
      e.cabana === proxima?.cabana &&
      e.llegada === proxima.llegada &&
      e.salida === proxima.salida,
  );
  const suyas = data?.filter((e) => e !== repetida);
  // Solo si tiene historial (doc 28 §53).
  if (isPending || (!isError && !suyas?.length)) return null;
  // Las canceladas al final: primero lo que vale.
  const filas = [...(suyas ?? [])].sort(
    (a, b) =>
      Number(a.estado === "cancelled") - Number(b.estado === "cancelled"),
  );
  const hecho = resumen(filas);
  return (
    <section>
      <h3 className="text-xs text-gray-500 mb-1">Cabañas</h3>
      {isError ? (
        <p className="text-gray-500">No se pudo leer Aloha.</p>
      ) : (
        <>
          {hecho && (
            <p className="mb-1.5 font-medium text-emerald-700">{hecho}</p>
          )}
          <ul className="border border-gray-200 rounded-lg divide-y divide-gray-100">
            {(todas ? filas : filas.slice(0, A_LA_VISTA)).map((e) => {
              const [nombre, color] = ESTADO[e.estado] ?? [
                e.estado,
                "bg-gray-100 text-gray-600",
              ];
              return (
                <li key={e.id} className="px-3 py-2">
                  <span className="flex items-center gap-2">
                    <span className="font-medium text-gray-900 truncate">
                      {e.cabana}
                    </span>
                    <span className="flex-1" />
                    <span
                      className={`text-[11px] px-2 py-0.5 rounded-full whitespace-nowrap ${color}`}
                    >
                      {nombre}
                    </span>
                  </span>
                  <span className="flex gap-2 text-xs text-gray-500">
                    <span className="whitespace-nowrap">
                      {formatFechaEvento(e.llegada)}
                    </span>
                    <span className="flex-1" />
                    <span className="whitespace-nowrap">
                      {plural(e.noches, "noche", "noches")} · {e.codigo}
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
          {!todas && filas.length > A_LA_VISTA && (
            <button
              type="button"
              onClick={() => setTodas(true)}
              className="mt-1 text-xs text-blue-700 hover:underline"
            >
              Ver las {filas.length}
            </button>
          )}
        </>
      )}
    </section>
  );
}
