import type { ReactNode } from "react";
import Tooltip from "../../components/Tooltip";
import type { Asignacion } from "../../types/people.types";
import {
  clp,
  horarioDe,
  montoDe,
  resumenDelGlobo,
  textoDelGlobo,
} from "./resumenDelGlobo";

// VER QUIÉN ESTÁ SIN PINCHAR (Felipe, 04-12-2026: «cuando paso el hover
// por el día donde ya hay garzones, puede mostrar quién, qué horario y
// cash sin pinchar»). El globo de una casilla con gente: cada uno con su
// horario y su monto, el total del día de ese cargo y, si faltan sillas,
// «Faltan 4». Todo sale de lo que la sábana ya tiene en pantalla.

export default function GloboDeLaCasilla({
  gente,
  necesita,
  aviso,
  noPueden,
}: {
  readonly gente: readonly Asignacion[];
  /** Las sillas del día; 0 en el Staff y en lo ya cerrado. */
  readonly necesita: number;
  /** Una línea arriba, ej: «Evento liquidado…» en una casilla achurada. */
  readonly aviso?: string;
  /** Las jornadas en que avisaron que no pueden (doc 10 §27). */
  readonly noPueden?: ReadonlySet<number>;
}) {
  const r = resumenDelGlobo(gente, necesita);
  return (
    <span className="block min-w-[15rem]">
      {aviso && <span className="block mb-1 text-gray-300">{aviso}</span>}
      <span className="grid grid-cols-[1fr_auto_auto] gap-x-3 gap-y-0.5">
        {gente.map((a) => (
          <span key={a.id} className="contents">
            <span className="truncate">
              {a.people?.name ?? "—"}
              {a.status === "confirmado" ? (
                <span className="text-emerald-300"> ✓</span>
              ) : noPueden?.has(a.id) ? (
                <span className="text-red-300"> · no puede</span>
              ) : (
                <span className="text-amber-300"> · por confirmar</span>
              )}
            </span>
            <span className="whitespace-nowrap tabular-nums text-gray-300">
              {horarioDe(a)}
            </span>
            <span className="whitespace-nowrap tabular-nums text-right">
              {montoDe(a)}
            </span>
          </span>
        ))}
      </span>
      <span className="mt-1 pt-1 border-t border-gray-700 flex justify-between gap-3 font-semibold">
        <span>Total del día</span>
        <span className="whitespace-nowrap tabular-nums">
          {clp(r.total)}
          {r.sinMonto > 0 && (
            <span className="font-normal text-amber-300">
              {" "}
              ({String(r.sinMonto)} sin monto)
            </span>
          )}
        </span>
      </span>
      {r.faltan > 0 && (
        <span className="block mt-0.5 font-semibold text-amber-300">
          Faltan {String(r.faltan)}
        </span>
      )}
    </span>
  );
}

/** La casilla con su globo; sin gente, la casilla sola (las vacías no
 *  llevan globo). */
export function ConGlobo({
  gente,
  necesita,
  aviso,
  noPueden,
  children,
}: {
  readonly gente: readonly Asignacion[];
  readonly necesita: number;
  readonly aviso?: string;
  readonly noPueden?: ReadonlySet<number>;
  readonly children: ReactNode;
}) {
  if (gente.length === 0) return <>{children}</>;
  return (
    <Tooltip
      flotante
      bloque
      ancho="amplio"
      titulo={textoDelGlobo(gente, necesita, aviso)}
      contenido={
        <GloboDeLaCasilla
          gente={gente}
          necesita={necesita}
          aviso={aviso}
          noPueden={noPueden}
        />
      }
    >
      {children}
    </Tooltip>
  );
}
