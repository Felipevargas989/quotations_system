import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Clock } from "lucide-react";
import ConfirmInline from "../../components/ConfirmInline";
import { toast } from "../../components/toast/Toast";
import {
  decidirLate,
  simularPago,
  type LateCheckout as Late,
  type ReservaDelChat,
} from "../../services/conversaciones.service";
import { humanizeApiError } from "../../utils/apiErrors";
import { diaDeEstadia } from "./reservas";

type Decision = "aceptar" | "rechazar" | "anular";

const ESTADO: Record<Late["estado"], string> = {
  pedido: "Por confirmar",
  cobrando: "Cobrando…",
  por_revisar: "Revísalo en Aloha",
  por_pagar: "Falta el pago",
  pagado: "Pagado",
  rechazado: "No se pudo",
  anulado: "Anulado",
};
const COLOR: Partial<Record<Late["estado"], string>> = {
  pedido: "border-amber-300 bg-amber-50 text-amber-900",
  por_revisar: "border-amber-300 bg-amber-50 text-amber-900",
  por_pagar: "border-blue-200 bg-blue-50 text-blue-800",
  pagado: "border-emerald-300 bg-emerald-100 text-emerald-900",
};
const HECHO: Record<Decision, string> = {
  aceptar: "El link ya le salió",
  rechazar: "Ya le avisamos",
  anular: "Late check-out anulado",
};
const PRINCIPAL =
  "px-3 py-1.5 text-sm font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 whitespace-nowrap disabled:opacity-50";
const SEGUNDO =
  "px-2 py-1.5 text-sm text-gray-600 hover:underline whitespace-nowrap disabled:opacity-50";

/** Quiere quedarse más tarde en la cabaña (doc 28 §79): lo decide Recepción. */
export default function LateCheckout({
  chat,
  reserva: r,
  late,
  mandado,
  puede,
  onCambio,
}: {
  readonly chat: number;
  readonly reserva: Pick<ReservaDelChat, "salida" | "simulada" | "se_puede">;
  readonly late: Late;
  /** Al cliente ya le salió el link. */
  readonly mandado: boolean;
  readonly puede: boolean;
  readonly onCambio: () => unknown;
}) {
  const [confirma, setConfirma] = useState<Decision | null>(null);
  const decidir = useMutation({
    mutationFn: (que: Decision) => decidirLate(chat, late.id, que),
    onSuccess: (_r, que) => toast.success(HECHO[que]),
    onError: (e) => toast.error(humanizeApiError(e, "No se pudo")),
    onSettled: () => {
      setConfirma(null);
      return onCambio();
    },
  });
  const simular = useMutation({
    mutationFn: () => simularPago(chat, "pagar_late"),
    onError: (e) => toast.error(humanizeApiError(e, "No se pudo simular")),
    onSettled: onCambio,
  });
  if (late.estado === "anulado") return null;

  const monto = `$${late.monto.toLocaleString("es-CL")}`;
  const ocupada = decidir.isPending || simular.isPending;
  const pregunta: Record<Decision, string> = {
    aceptar:
      late.estado === "por_pagar"
        ? `Le manda al cliente el link por ${monto}. ¿Mandarlo?`
        : `¿La cabaña no se entrega a otra persona el ${diaDeEstadia(r.salida)}? Suma ${monto} a su reserva y le manda el link.`,
    rechazar: "Le avisa al cliente que entrega la cabaña a las 12:00. ¿Avisar?",
    anular: "El link deja de servir. ¿Anular el late check-out?",
  };
  const porDecidir = late.estado === "pedido";
  const porMandar = late.estado === "por_pagar" && !mandado;
  const seAnula =
    late.estado === "por_pagar" ||
    late.estado === "por_revisar" ||
    (porDecidir && !!late.cargo_en);

  return (
    <div
      role="group"
      aria-label="Late check-out"
      className="mt-2 border-t border-emerald-200 pt-2"
    >
      <p className="flex items-center gap-1.5 text-gray-900">
        <Clock className="w-3.5 h-3.5 shrink-0 text-emerald-700" />
        Late check-out hasta las 18:00
        <span
          className={`px-1.5 rounded-full border text-xs whitespace-nowrap ${COLOR[late.estado] ?? "border-gray-300 bg-gray-50 text-gray-700"}`}
        >
          {ESTADO[late.estado]}
        </span>
        <span className="flex-1" />
        <span className="font-semibold whitespace-nowrap">{monto}</span>
      </p>
      {late.estado === "por_revisar" && (
        <p className="mt-1 text-xs text-amber-900">
          Aloha no confirmó si quedó el cargo. Míralo ahí: si está, quítalo y
          anula este.
        </p>
      )}
      {confirma ? (
        <div className="mt-2">
          <ConfirmInline
            question={pregunta[confirma]}
            yesLabel={
              {
                aceptar: "Sí, mandar",
                rechazar: "Sí, avisar",
                anular: "Sí, anular",
              }[confirma]
            }
            tono={confirma === "aceptar" ? "exito" : undefined}
            busy={ocupada}
            onYes={() => decidir.mutate(confirma)}
            onNo={() => setConfirma(null)}
          />
        </div>
      ) : (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-gray-600">
          {(porDecidir || porMandar) && (
            <button
              type="button"
              disabled={ocupada || !puede || !r.se_puede}
              onClick={() => setConfirma("aceptar")}
              className={PRINCIPAL}
            >
              {porMandar || late.cargo_en
                ? "Mandar link de pago"
                : "Se puede: mandar link"}
            </button>
          )}
          {porDecidir && !late.cargo_en && (
            <button
              type="button"
              disabled={ocupada || !puede}
              onClick={() => setConfirma("rechazar")}
              className={SEGUNDO}
            >
              No se puede
            </button>
          )}
          {r.simulada && late.estado === "por_pagar" && (
            <button
              type="button"
              disabled={ocupada}
              onClick={() => simular.mutate()}
              className="px-3 py-1.5 text-sm font-medium rounded-lg bg-violet-600 text-white hover:bg-violet-700 whitespace-nowrap disabled:opacity-50"
            >
              Simular que lo pagó
            </button>
          )}
          {seAnula && (
            <button
              type="button"
              disabled={ocupada || !puede}
              onClick={() => setConfirma("anular")}
              className={SEGUNDO}
            >
              Anular
            </button>
          )}
          {!puede && (porDecidir || seAnula) && (
            <span>Tu cargo no reserva ni cobra desde el chat</span>
          )}
        </div>
      )}
    </div>
  );
}
