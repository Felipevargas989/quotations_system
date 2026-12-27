import { Mail, Phone } from "lucide-react";
import { useState } from "react";
import type { FilaDeSeguimiento } from "../services/revisarSeguimientos.service";
import RevisarSeguimientos from "./RevisarSeguimientos";

const COLOR = {
  enviar: "bg-violet-600 hover:bg-violet-700",
  llamar: "bg-red-600 hover:bg-red-700",
};

/** El de una cotización, en su tarjeta y en su ficha: abre la misma ventana
 *  de «Generar seguimientos» solo con ella (doc 28 §91). */
export default function BotonDeSeguimiento({
  fila,
  compacto = false,
}: {
  readonly fila: FilaDeSeguimiento | undefined;
  /** En la línea de abajo de la tarjeta: del alto de los chips. */
  readonly compacto?: boolean;
}) {
  const [abierto, setAbierto] = useState(false);
  // Con la ventana abierta se queda aunque ya se haya enviado.
  if (!abierto && (!fila || fila.grupo === "todavia_no")) return null;
  const llamar = fila?.grupo === "llamar";
  return (
    // La tarjeta entera abre la ficha: lo de aquí no sigue de largo.
    <span className="inline-flex" onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        onClick={() => setAbierto(true)}
        title={fila?.motivo ?? "Ver lo que se le escribe y enviarlo"}
        className={`inline-flex items-center gap-1 rounded px-2 text-xs font-semibold text-white ${
          compacto ? "py-0.5 border border-transparent" : "py-1"
        } ${COLOR[llamar ? "llamar" : "enviar"]}`}
      >
        {llamar ? (
          <Phone size={13} aria-hidden />
        ) : (
          <Mail size={13} aria-hidden />
        )}
        {llamar ? "Llamar o dar de baja" : "Generar seguimiento"}
      </button>
      {abierto && (
        <RevisarSeguimientos
          filas={fila ? [fila] : []}
          onCerrar={() => setAbierto(false)}
        />
      )}
    </span>
  );
}
