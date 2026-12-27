import { useState } from "react";
import { useAuth } from "../contexts/AuthContext";
import { tieneDerecho } from "../constants/permissions";
import IconoWhatsApp from "./IconoWhatsApp";
import SeguimientoPorWhatsapp from "./SeguimientoPorWhatsapp";

/** Escribirle al cliente por su cotización, desde el número de la empresa
 *  (doc 28 §90). Quien no usa Comunicaciones sigue con su propio WhatsApp. */
export default function BotonDeWhatsapp({
  id,
  numero,
  enlace = null,
}: {
  readonly id: string;
  readonly numero: number;
  readonly enlace?: string | null;
}) {
  const { company, permisos } = useAuth();
  const [abierto, setAbierto] = useState(false);
  const clases =
    "inline-flex items-center gap-1.5 rounded-lg bg-[#25D366] px-3 py-1.5 text-sm font-semibold text-white hover:brightness-95";
  const dentro = (
    <>
      <IconoWhatsApp size={16} />
      WhatsApp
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
    <>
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
    </>
  );
}
