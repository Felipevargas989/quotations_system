import { Clock, Sparkles, UserRound } from "lucide-react";
import type { Conversacion } from "../../services/conversaciones.service";

/** La hora en que el equipo recibe lo que Bela siguió de noche. */
const ENTREGA = "9:00";

const primerNombre = (c: Conversacion) =>
  c.asignada_nombre?.trim().split(/\s+/)[0];

/** Lo siguió Bela de noche y en la mañana pasa a una persona. */
const pasaEnLaManana = (c: Conversacion) =>
  Boolean(c.atiende_belia && c.espera_equipo_en);

/** Es de Bela y lleva más de 5 minutos sin contestar (§88 y §99). */
const belaNoContesto = (c: Conversacion) =>
  Boolean(c.atiende_belia && !c.espera_equipo_en);

/** Quién responde el chat ahora: un solo nombre (doc 28 §97). */
export function ChipDelResponsable({ c }: { readonly c: Conversacion }) {
  const deBela = pasaEnLaManana(c);
  const callada = belaNoContesto(c);
  const Icono = deBela || callada ? Sparkles : UserRound;
  return (
    <span
      className={`flex shrink-0 items-center gap-1 rounded-full border px-1.5 text-[11px] font-medium ${
        deBela
          ? "border-violet-200 bg-violet-50 text-violet-800"
          : "animate-vibrar-cada-tanto border-amber-200 bg-amber-50 text-amber-800 motion-reduce:animate-none"
      }`}
    >
      <Icono aria-hidden="true" className="h-3 w-3 shrink-0" />
      <span className="max-w-28 truncate">
        {deBela
          ? "Bela"
          : callada
            ? "Bela no contestó"
            : (primerNombre(c) ?? "Sin asignar")}
      </span>
    </span>
  );
}

/** Por qué le quedó a una persona. En la lista, una línea; en el chat, entero. */
export function LoPendiente({
  c,
  enElChat = false,
}: {
  readonly c: Conversacion;
  readonly enElChat?: boolean;
}) {
  const deBela = pasaEnLaManana(c);
  if (!c.espera_equipo_en || (!deBela && !c.pendiente)) return null;
  const cuando = `A las ${ENTREGA} pasa a ${primerNombre(c) ?? "una persona"}`;
  const texto = deBela
    ? `${cuando}${c.pendiente ? `: ${c.pendiente}` : ""}`
    : `Pendiente: ${c.pendiente ?? ""}`;
  const color = deBela ? "text-violet-800" : "text-amber-800";
  if (!enElChat)
    return (
      <span title={texto} className={`mt-1 block truncate text-xs ${color}`}>
        {texto}
      </span>
    );
  return (
    <p
      className={`flex items-start gap-2 border-b px-4 py-2 text-sm ${color} ${
        deBela
          ? "border-violet-200 bg-violet-50"
          : "border-amber-200 bg-amber-50"
      }`}
    >
      <Clock aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
      {texto}
    </p>
  );
}
