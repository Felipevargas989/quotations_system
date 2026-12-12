import { Copy } from "lucide-react";
import IconoWhatsApp from "../../components/IconoWhatsApp";
import { toast } from "../../components/toast/Toast";
import type { PersonaConTurnos } from "../../services/turnos.service";
import { useEnviado } from "./useConfirmaciones";

/** Copiar el link de una persona, o abrir WhatsApp con el mensaje escrito
 *  (doc 10 §27). Eventia no envía nada sola. */
export default function BotonesDelLink({
  p,
}: {
  readonly p: PersonaConTurnos;
}) {
  const enviado = useEnviado();
  if (!p.enlace) return null;
  const { url, whatsapp, enviado_en } = p.enlace;
  const faltan = p.turnos.some((t) => t.estado === "pendiente");
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast.success(`Link de ${p.nombre} copiado.`);
      enviado.mutate(p.person_id);
    } catch {
      toast.error("No se pudo copiar el link.");
    }
  };
  return (
    <div className="flex items-center justify-end gap-2">
      <button
        type="button"
        onClick={() => void copiar()}
        aria-label={`Copiar el link de ${p.nombre}`}
        className="flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
      >
        <Copy className="h-3.5 w-3.5" /> Copiar
      </button>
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
