import { useState } from "react";
import { useAuth } from "../contexts/AuthContext";
import { tieneDerecho } from "../constants/permissions";
import IconoWhatsApp from "./IconoWhatsApp";
import SeguimientoPorWhatsapp from "./SeguimientoPorWhatsapp";

const ESTILO = {
  ficha:
    "gap-1.5 px-3 py-1.5 rounded-lg bg-[#25D366] text-sm hover:brightness-95",
  aviso: "gap-1 rounded bg-emerald-600 px-2 py-1 text-xs hover:bg-emerald-700",
  /** Del alto de los chips de la tarjeta. */
  tarjeta:
    "gap-1 rounded bg-emerald-600 px-2 py-0.5 border border-transparent text-xs hover:bg-emerald-700",
};

/** Escribirle al cliente por su cotización, desde el número de la empresa
 *  (doc 28 §90). Quien no usa Comunicaciones sigue con su propio WhatsApp. */
export default function BotonDeWhatsapp({
  id,
  numero,
  enlace = null,
  donde,
}: {
  readonly id: string;
  readonly numero: number;
  readonly enlace?: string | null;
  readonly donde: keyof typeof ESTILO;
}) {
  const { company, permisos } = useAuth();
  const [abierto, setAbierto] = useState(false);
  const clases = `inline-flex items-center font-semibold text-white ${ESTILO[donde]}`;
  const dentro = (
    <>
      <IconoWhatsApp size={donde === "ficha" ? 16 : 13} />
      {donde === "ficha" ? "WhatsApp" : "Seguimiento por WhatsApp"}
    </>
  );
  if (
    !permisos.includes("conversaciones") ||
    !tieneDerecho(company, "conversaciones")
  )
    return enlace ? (
      <a
        href={enlace}
        target="_blank"
        rel="noreferrer"
        className={clases}
        title="Abrir WhatsApp con el mandante"
      >
        {dentro}
      </a>
    ) : null;
  return (
    // La tarjeta entera abre la ficha: lo de aquí no sigue de largo.
    <span className="inline-flex" onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        onClick={() => setAbierto(true)}
        className={clases}
        title="Escribirle desde el WhatsApp de la empresa"
      >
        {dentro}
      </button>
      {abierto && (
        <SeguimientoPorWhatsapp
          id={id}
          numero={numero}
          enlace={enlace}
          onCerrar={() => setAbierto(false)}
        />
      )}
    </span>
  );
}
