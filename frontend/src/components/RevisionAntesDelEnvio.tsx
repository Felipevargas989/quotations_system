import { OctagonAlert, TriangleAlert } from "lucide-react";
import { useState } from "react";

// LA REVISIÓN ANTES DEL ENVÍO (doc 13 §«La revisión de lo que lleva»): lo
// grave en rojo, que frena; los avisos en ámbar, que no; y «Revisado, sale
// igual» con su motivo obligatorio, que queda en la bitácora con el nombre
// de quien lo escribió. La misma pieza en la tarjeta de BelIA y en
// «Enviar cotización» de la ficha.

type Props = {
  graves: string[];
  avisos: string[];
  /** Mientras el motor trabaja: el botón se apaga. */
  ocupado?: boolean;
  /** «Revisado, sale igual», con el motivo ya escrito. Sin esto, solo se
   *  muestra lo que encontró. */
  onSaleIgual?: (motivo: string) => void;
};

/** Lo mismo que pide el motor (`LARGO_MINIMO_DEL_MOTIVO`). */
const LARGO_MINIMO = 5;

export default function RevisionAntesDelEnvio({
  graves,
  avisos,
  ocupado = false,
  onSaleIgual,
}: Props) {
  const [motivo, setMotivo] = useState("");
  const [falta, setFalta] = useState(false);
  const confirmar = () => {
    if (motivo.trim().length < LARGO_MINIMO) {
      setFalta(true);
      return;
    }
    onSaleIgual?.(motivo.trim());
  };
  return (
    <div className="space-y-2">
      {graves.length > 0 && (
        <ul className="space-y-1 rounded-lg bg-red-50 px-2.5 py-2 text-xs text-red-800 ring-1 ring-red-200">
          {graves.map((g, i) => (
            <li key={i} className="flex gap-1.5">
              <OctagonAlert
                size={13}
                className="mt-0.5 shrink-0"
                aria-hidden="true"
              />
              {g}
            </li>
          ))}
        </ul>
      )}
      {avisos.length > 0 && (
        <ul className="space-y-1 rounded-lg bg-amber-50 px-2.5 py-2 text-xs text-amber-800">
          {avisos.map((a, i) => (
            <li key={i} className="flex gap-1.5">
              <TriangleAlert
                size={13}
                className="mt-0.5 shrink-0"
                aria-hidden="true"
              />
              {a}
            </li>
          ))}
        </ul>
      )}
      {graves.length > 0 && onSaleIgual && (
        <div className="space-y-1.5">
          <label className="block text-xs font-medium text-slate-700">
            ¿Es a propósito? Escribe por qué sale igual (queda en la bitácora
            con tu nombre):
            <input
              type="text"
              value={motivo}
              maxLength={500}
              onChange={(e) => {
                setMotivo(e.target.value);
                if (falta) setFalta(false);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") confirmar();
              }}
              placeholder="Ej.: almuerzo vegetariano, lo pidió así el cliente"
              className={`mt-1 w-full rounded-lg border px-2.5 py-1.5 text-sm font-normal text-slate-800 focus:outline-none focus:ring-2 ${
                falta
                  ? "border-red-400 focus:ring-red-300"
                  : "border-slate-300 focus:ring-blue-300"
              }`}
            />
          </label>
          {falta && (
            <p className="text-xs text-red-700">
              Falta el motivo: sin eso no sale.
            </p>
          )}
          <button
            type="button"
            onClick={confirmar}
            disabled={ocupado}
            className="min-h-[36px] w-full rounded-xl px-3 text-sm font-semibold text-red-700 ring-1 ring-red-300 hover:bg-red-50 disabled:opacity-50"
          >
            {ocupado ? "Preparando…" : "Revisado, sale igual"}
          </button>
        </div>
      )}
    </div>
  );
}
