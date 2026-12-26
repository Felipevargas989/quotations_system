import { useRef } from "react";
import { Loader2, Paperclip } from "lucide-react";

/** El clip de la caja de respuesta: una foto o un PDF (doc 28 §87). */
export default function Adjuntar({
  desactivado,
  subiendo,
  onElegir,
}: {
  readonly desactivado: boolean;
  readonly subiendo: boolean;
  readonly onElegir: (archivo: File) => void;
}) {
  const entrada = useRef<HTMLInputElement>(null);
  const Icono = subiendo ? Loader2 : Paperclip;
  return (
    <>
      <input
        ref={entrada}
        type="file"
        accept="image/jpeg,image/png,image/webp,application/pdf"
        hidden
        aria-label="Foto o PDF"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) onElegir(f);
        }}
      />
      <button
        type="button"
        disabled={desactivado || subiendo}
        onClick={() => entrada.current?.click()}
        aria-label="Adjuntar foto o PDF"
        title={subiendo ? "Subiendo…" : "Adjuntar foto o PDF"}
        className="shrink-0 p-2 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
      >
        <Icono className={`w-5 h-5 ${subiendo ? "animate-spin" : ""}`} />
      </button>
    </>
  );
}
