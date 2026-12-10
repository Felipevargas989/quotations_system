import { esAtrasado } from "./antiguedad";

/** El chip de días, en una palabra: «Hoy», «Viene», «12d». */
export default function ChipDeDias({ dias }: { readonly dias: number | null }) {
  if (dias == null) return null;
  const texto = dias < 0 ? "Viene" : dias === 0 ? "Hoy" : `${dias}d`;
  const clase = esAtrasado(dias)
    ? "bg-red-100 text-red-800"
    : dias < 0
      ? "bg-gray-100 text-gray-600"
      : "bg-amber-100 text-amber-800";
  return (
    <span
      title={
        dias < 0
          ? "Todavía no llega su fecha"
          : `${dias} ${dias === 1 ? "día" : "días"} esperando`
      }
      className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${clase}`}
    >
      {texto}
    </span>
  );
}
