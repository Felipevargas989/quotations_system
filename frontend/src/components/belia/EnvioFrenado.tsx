import { OctagonAlert } from "lucide-react";
import { Link } from "react-router-dom";
import RevisionAntesDelEnvio from "../RevisionAntesDelEnvio";
import type { PropuestaEnPantalla } from "./useBelia";

// LA TARJETA DE UN ENVÍO FRENADO (doc 13; doc 20 §19): la revisión antes
// del envío encontró algo grave y BelIA no escribió el correo. Se corrige
// en el cotizador y se vuelve a pedir, o se marca «Revisado, sale igual»
// con el motivo: entonces BelIA escribe el correo y la tarjeta cambia por
// la de siempre, con su «Sí, enviar». «Enviar todas» no la incluye.

type Props = {
  p: PropuestaEnPantalla;
  onSaleIgual: (motivo: string) => void;
  onDescartar: () => void;
  alNavegar?: () => void;
};

export default function EnvioFrenado({
  p,
  onSaleIgual,
  onDescartar,
  alNavegar,
}: Props) {
  const ocupado = p.estado === "enviando";
  return (
    <article className="rounded-2xl border border-red-200 bg-white text-sm shadow-sm">
      <header className="flex items-center gap-2 rounded-t-2xl bg-red-50 px-3.5 py-2">
        <OctagonAlert
          size={15}
          className="shrink-0 text-red-700"
          aria-hidden="true"
        />
        <p className="min-w-0 flex-1 truncate font-semibold text-slate-800">
          Frenada por la revisión
          {p.numero != null && ` · N° ${p.numero}`}
          {p.cliente ? ` · ${p.cliente}` : ""}
        </p>
      </header>
      <div className="space-y-2.5 px-3.5 py-3">
        {p.estado === "descartada" ? (
          <p className="text-slate-500">No se envió.</p>
        ) : (
          <>
            <p className="font-medium text-slate-800">
              No escribí el correo: falta algo grave.
            </p>
            <RevisionAntesDelEnvio
              graves={p.frenada?.graves ?? []}
              avisos={p.frenada?.avisos ?? []}
              ocupado={ocupado}
              onSaleIgual={
                p.estado === "pendiente" || ocupado ? onSaleIgual : undefined
              }
            />
            {p.mensaje && (
              <p className="rounded-lg bg-amber-50 px-2.5 py-2 text-xs text-amber-800">
                {p.mensaje}
              </p>
            )}
            <div className="flex gap-2 pt-1">
              {p.enlace && (
                <Link
                  to={p.enlace}
                  onClick={alNavegar}
                  className="flex min-h-[40px] flex-1 items-center justify-center rounded-xl bg-blue-600 px-3 font-semibold text-white hover:bg-blue-700"
                >
                  Abrir en el cotizador
                </Link>
              )}
              {p.estado === "pendiente" && (
                <button
                  type="button"
                  onClick={onDescartar}
                  className="min-h-[40px] rounded-xl px-4 font-medium text-slate-600 ring-1 ring-slate-300 hover:bg-slate-50"
                >
                  No
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </article>
  );
}
