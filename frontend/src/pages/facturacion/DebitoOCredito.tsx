import { useMutation } from "@tanstack/react-query";
import { toast } from "../../components/toast/Toast";
import { marcarTarjeta } from "../../services/cobros.service";
import { humanizeApiError } from "../../utils/apiErrors";
import { useCobrosAlDia } from "./cobros";

// DÉBITO O CRÉDITO (doc 26 §7.5; Felipe, 28-12-2026: *"se trae todo
// automático menos si es tarjeta… elegir si es débito o crédito"*). Aloha
// solo dice «tarjeta»: es lo único que recepción marca. Se puede corregir
// mientras la caja siga abierta.

const OPCIONES = [
  { value: "debito", label: "Débito" },
  { value: "credito", label: "Crédito" },
] as const;
export type TarjetaElegida = (typeof OPCIONES)[number]["value"];

/** Los dos botones, sin guardar nada. */
export function BotonesDeTarjeta({
  valor,
  ocupado = false,
  onElegir,
}: {
  readonly valor: string | null;
  readonly ocupado?: boolean;
  readonly onElegir: (medio: TarjetaElegida) => void;
}) {
  return (
    <span role="group" aria-label="Débito o crédito" className="inline-flex">
      {OPCIONES.map((o, i) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={valor === o.value}
          disabled={ocupado}
          onClick={() => valor !== o.value && onElegir(o.value)}
          className={`whitespace-nowrap border px-2.5 py-0.5 text-xs font-semibold disabled:opacity-50 ${
            i === 0 ? "rounded-l-lg" : "-ml-px rounded-r-lg"
          } ${
            valor === o.value
              ? "z-10 border-blue-600 bg-blue-600 text-white"
              : valor === "tarjeta"
                ? "border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"
                : "border-gray-300 bg-white text-gray-600 hover:bg-gray-50"
          }`}
        >
          {o.label}
        </button>
      ))}
    </span>
  );
}

/** Los de un pago ya entrado: elegir guarda. */
export default function DebitoOCredito({
  pagoId,
  medio,
}: {
  readonly pagoId: number;
  readonly medio: string | null;
}) {
  const alDia = useCobrosAlDia();
  const marcar = useMutation({
    mutationFn: (elegido: TarjetaElegida) => marcarTarjeta(pagoId, elegido),
    onSuccess: alDia,
    onError: (e) => toast.error(humanizeApiError(e, "No se pudo marcar.")),
  });
  return (
    <BotonesDeTarjeta
      valor={marcar.isPending ? marcar.variables : medio}
      ocupado={marcar.isPending}
      onElegir={(m) => marcar.mutate(m)}
    />
  );
}
