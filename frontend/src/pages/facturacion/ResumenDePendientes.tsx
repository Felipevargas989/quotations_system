import { ArrowRight } from "lucide-react";

/**
 * «TODO»: LO PENDIENTE DE CADA ORIGEN (doc 19 §9.71). Arriba de la lista
 * del mes completo, una tarjeta por origen con lo que espera, que lleva a
 * su pestaña. Sin nada pendiente, no se ve.
 */

export interface PendienteDeOrigen<K extends string> {
  key: K;
  label: string;
  cuantos: number;
  /** Qué es lo pendiente: «eventos por facturar», «por boletear»… */
  que: string;
}

export default function ResumenDePendientes<K extends string>({
  pendientes,
  onIr,
}: {
  readonly pendientes: readonly PendienteDeOrigen<K>[];
  readonly onIr: (k: K) => void;
}) {
  const conAlgo = pendientes.filter((p) => p.cuantos > 0);
  if (conAlgo.length === 0) return null;
  return (
    <section
      aria-label="Pendiente por origen"
      className="grid grid-cols-1 gap-3 sm:grid-cols-3"
    >
      {conAlgo.map((p) => (
        <button
          key={p.key}
          type="button"
          onClick={() => onIr(p.key)}
          className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-left hover:bg-amber-100"
        >
          <span>
            <span className="block text-sm font-semibold text-amber-900">
              {p.label}
            </span>
            <span className="text-xs text-amber-800">
              {p.cuantos} {p.que}
            </span>
          </span>
          <ArrowRight size={16} className="text-amber-700" />
        </button>
      ))}
    </section>
  );
}
