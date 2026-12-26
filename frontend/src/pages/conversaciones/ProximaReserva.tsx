import type { ReservaDelChat } from "../../services/conversaciones.service";
import { formatFechaEvento } from "../../utils/dates";
import { pesos } from "../../utils/reembolsosDelEvento";
import { ESTADO_DEL_LATE } from "./reservas";

const ESTADO: Partial<Record<ReservaDelChat["estado"], [string, string]>> = {
  reservada: ["Falta el pago", "bg-amber-100 text-amber-800"],
  por_revisar: ["Por revisar", "bg-amber-100 text-amber-800"],
  confirmada: ["Confirmada", "bg-blue-100 text-blue-800"],
};

/** La cabaña que reservó por el chat, en la ficha (doc 28 §80). Al apretarla
 *  se abre en el chat. */
export default function ProximaReserva({
  r,
  abierta,
  onVer,
}: {
  readonly r: ReservaDelChat;
  readonly abierta: boolean;
  readonly onVer: () => void;
}) {
  const [nombre, color] = ESTADO[r.estado] ?? [r.estado, "bg-gray-100"];
  const late =
    r.late && r.late.estado !== "anulado" && r.late.estado !== "rechazado"
      ? r.late
      : null;
  return (
    <section>
      <h3 className="text-xs text-gray-500 mb-1">Próxima reserva</h3>
      <button
        type="button"
        aria-pressed={abierta}
        onClick={onVer}
        className={`block w-full text-left border rounded-lg px-3 py-2 ${
          abierta
            ? "border-emerald-300 bg-emerald-50"
            : "border-gray-200 hover:bg-gray-50"
        }`}
      >
        <span className="flex items-center gap-2">
          <span className="font-medium text-gray-900 truncate">{r.cabana}</span>
          <span className="flex-1" />
          <span
            className={`text-[11px] px-2 py-0.5 rounded-full whitespace-nowrap ${color}`}
          >
            {nombre}
          </span>
        </span>
        <span className="flex gap-2 text-xs text-gray-500">
          <span className="whitespace-nowrap">
            {formatFechaEvento(r.llegada)}
          </span>
          <span className="flex-1" />
          <span className="whitespace-nowrap">{pesos(r.total)}</span>
        </span>
        {late && (
          <span className="flex gap-2 text-xs text-gray-900">
            <span className="whitespace-nowrap">Late check-out</span>
            <span className="flex-1" />
            <span className="whitespace-nowrap">
              {ESTADO_DEL_LATE[late.estado]}
            </span>
          </span>
        )}
      </button>
    </section>
  );
}
