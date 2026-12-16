import { Copy } from "lucide-react";
import IconoWhatsApp from "../../components/IconoWhatsApp";
import { toast } from "../../components/toast/Toast";
import type { PersonaConTurnos } from "../../services/turnos.service";
import { useEnviado } from "./useConfirmaciones";

/** «Copiar» el link de una persona. `grande` es el del encabezado de la
 *  ficha, del porte del botón de WhatsApp que tiene al lado. */
export function BotonCopiarLink({
  personId,
  nombre,
  traerUrl,
  grande = false,
}: {
  readonly personId: number;
  readonly nombre: string;
  /** El link; si todavía viene en camino, se espera. */
  readonly traerUrl: () => string | Promise<string>;
  readonly grande?: boolean;
}) {
  const enviado = useEnviado();
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(await traerUrl());
      toast.success(`Link de ${nombre} copiado.`);
      enviado.mutate(personId);
    } catch {
      toast.error("No se pudo copiar el link.");
    }
  };
  return (
    <button
      type="button"
      onClick={() => void copiar()}
      aria-label={`Copiar el link de ${nombre}`}
      className={`flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-gray-300 bg-white px-3 py-1.5 font-medium text-gray-700 hover:bg-gray-50 ${grande ? "text-sm" : "text-xs"}`}
    >
      <Copy className={grande ? "h-4 w-4" : "h-3.5 w-3.5"} />
      <span>
        Copiar{grande && <span className="hidden sm:inline"> link</span>}
      </span>
    </button>
  );
}

/** Copiar el link de una persona, o abrir WhatsApp con el mensaje escrito
 *  (doc 10 §27). Eventia no envía nada sola. En la ficha, «Copiar» va en el
 *  encabezado (`sinCopiar`). */
export default function BotonesDelLink({
  p,
  sinCopiar = false,
}: {
  readonly p: PersonaConTurnos;
  readonly sinCopiar?: boolean;
}) {
  const enviado = useEnviado();
  if (!p.enlace) return null;
  const { url, whatsapp, enviado_en } = p.enlace;
  const faltan = p.turnos.some((t) => t.estado === "pendiente");
  return (
    <div className="flex items-center justify-end gap-2">
      {!sinCopiar && (
        <BotonCopiarLink
          personId={p.person_id}
          nombre={p.nombre}
          traerUrl={() => url}
        />
      )}
      {whatsapp && faltan && (
        <a
          href={whatsapp}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => enviado.mutate(p.person_id)}
          className="flex items-center gap-1.5 rounded-lg bg-[#25D366] px-3 py-1.5 text-xs font-semibold text-white hover:brightness-95"
        >
          <IconoWhatsApp size={14} />
          {enviado_en ? "Recordar" : "Enviar"}
        </a>
      )}
    </div>
  );
}
