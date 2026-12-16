import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { linkDePersona } from "../../services/turnos.service";
import type { Persona } from "../../types/people.types";
import { hoyEnChile, hoyEnChileMas } from "../../utils/dates";
import BotonesDelLink, { BotonCopiarLink } from "./BotonesDelLink";
import {
  conAlgoPendiente,
  detalleDe,
  ESTADOS,
  estadoDePersona,
} from "./confirmaciones";
import { CONFIRMACIONES, useConfirmaciones } from "./useConfirmaciones";

// EL LINK DE CONFIRMACIÓN, EN LA FICHA (Felipe, 12-12-2026: «el botón de
// enviar debería estar en la ficha de cada persona»). Desde el 15-12 (§27.2)
// «Copiar link» está siempre, con o sin turnos; la franja con la respuesta,
// solo cuando falta confirmar algo o avisó que no puede.

const useLinkDe = (personId: number) =>
  useConfirmaciones(hoyEnChile(), hoyEnChileMas(60), personId);

/** El link se pide una sola vez y en un solo lugar: si lo crearan dos a la
 *  vez, el que se copió podría no servir. */
const consultaDelLink = (personId: number) => ({
  queryKey: ["people", "link", personId] as const,
  queryFn: () => linkDePersona(personId),
  staleTime: 5 * 60_000,
});

/** «Copiar link» en el encabezado de la ficha, entre WhatsApp y el basurero
 *  (Felipe, 13-12-2026). Sale junto con la ficha, sin esperar al link. */
export function CopiarLinkDeLaFicha({
  persona,
}: {
  readonly persona: Persona;
}) {
  const qc = useQueryClient();
  const { personas, sinLink } = useLinkDe(persona.id);
  // El link es para freelance: la planta, solo si tiene un turno así.
  const tiene =
    persona.status !== "bloqueada" &&
    (persona.default_kind !== "planta" || personas.length > 0);
  const consulta = consultaDelLink(persona.id);
  useQuery({ ...consulta, enabled: tiene });

  // Con días nuevos el link se alarga, y la franja lo vuelve a leer.
  const falta = tiene && sinLink > 0;
  useEffect(() => {
    if (!falta) return;
    void qc
      .fetchQuery({ ...consultaDelLink(persona.id), staleTime: 0 })
      .then(() => qc.invalidateQueries({ queryKey: CONFIRMACIONES }))
      .catch(() => undefined);
  }, [falta, persona.id, qc]);

  if (!tiene) return null;
  return (
    <BotonCopiarLink
      personId={persona.id}
      nombre={persona.name}
      traerUrl={() => qc.fetchQuery(consulta)}
      grande
    />
  );
}

export default function LinkDeConfirmacion({
  personId,
}: {
  readonly personId: number;
}) {
  const p = useLinkDe(personId).personas[0];
  if (!p || !conAlgoPendiente(p)) return null;
  const e = ESTADOS[estadoDePersona(p)];
  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-gray-200 px-4 py-3">
      <div>
        <p className="flex items-center gap-2 text-sm font-semibold text-gray-900">
          Link de confirmación
          <span
            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${e.chip}`}
          >
            {e.texto}
          </span>
        </p>
        <p className="mt-0.5 text-xs text-gray-600">
          {[
            p.turnos.length === 1
              ? "1 turno"
              : `${String(p.turnos.length)} turnos`,
            detalleDe(p),
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>
      <BotonesDelLink p={p} sinCopiar />
    </div>
  );
}
