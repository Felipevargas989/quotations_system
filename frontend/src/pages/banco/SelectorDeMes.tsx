import { ChevronLeft, ChevronRight } from "lucide-react";
import { moverMes, nombreDelMes } from "./textos";

const FLECHA =
  "rounded-lg p-1 text-gray-600 hover:bg-gray-100 disabled:opacity-30";

/** Un mes a la vez, con sus flechas (Banco e Impuestos, doc 29). */
export default function SelectorDeMes({
  mes,
  desde,
  hasta,
  onCambio,
}: {
  readonly mes: string;
  /** Los extremos, si los hay. */
  readonly desde?: string;
  readonly hasta?: string;
  readonly onCambio: (mes: string) => void;
}) {
  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        aria-label="Mes anterior"
        disabled={!!desde && mes <= desde}
        onClick={() => onCambio(moverMes(mes, -1))}
        className={FLECHA}
      >
        <ChevronLeft size={18} />
      </button>
      <span className="min-w-[9rem] text-center text-sm font-semibold text-gray-900">
        {nombreDelMes(mes)}
      </span>
      <button
        type="button"
        aria-label="Mes siguiente"
        disabled={!!hasta && mes >= hasta}
        onClick={() => onCambio(moverMes(mes, 1))}
        className={FLECHA}
      >
        <ChevronRight size={18} />
      </button>
    </div>
  );
}
