import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { BedDouble } from "lucide-react";
import ConfirmInline from "../../components/ConfirmInline";
import { toast } from "../../components/toast/Toast";
import {
  descartarReserva,
  reservarCabana,
  type ReservaDelChat,
} from "../../services/conversaciones.service";
import { humanizeApiError } from "../../utils/apiErrors";
import { cuandoVence, diaDeEstadia, textoDeReserva } from "./reservas";

const pesos = (n: number) => `$${n.toLocaleString("es-CL")}`;

const CABECERA = {
  preparada: "Reserva lista para aprobar",
  creando: "Reservando en Aloha…",
  reservada: "Reservada en Aloha",
  por_revisar: "Revísala en Aloha",
};

/** La cabaña que BelIA dejó lista (doc 28 §22). La reserva una persona. */
export default function Reserva({
  chat,
  reserva: r,
  onCambio,
  onAvisar,
}: {
  readonly chat: number;
  readonly reserva: ReservaDelChat;
  readonly onCambio: () => unknown;
  /** Deja el aviso escrito en la caja: lo manda la persona. */
  readonly onAvisar: (texto: string) => void;
}) {
  const [confirma, setConfirma] = useState(false);
  const reservar = useMutation({
    mutationFn: () => reservarCabana(chat, r.id),
    onSuccess: (nueva) => {
      if (nueva?.estado === "reservada") toast.success("Reservada en Aloha");
    },
    onError: (e) => toast.error(humanizeApiError(e, "No se pudo reservar")),
    onSettled: () => {
      setConfirma(false);
      return onCambio();
    },
  });
  const descartar = useMutation({
    mutationFn: () => descartarReserva(chat, r.id),
    onError: (e) => toast.error(humanizeApiError(e, "No se pudo descartar")),
    onSettled: onCambio,
  });
  const ocupada = reservar.isPending || descartar.isPending;
  const alerta = r.estado === "por_revisar";

  return (
    <section
      aria-label="Reserva de cabaña"
      className={`mx-3 mt-3 rounded-lg border px-3 py-2 text-sm ${
        alerta
          ? "border-amber-300 bg-amber-50"
          : "border-emerald-200 bg-emerald-50"
      }`}
    >
      <p
        className={`flex items-center gap-1.5 text-xs font-medium ${alerta ? "text-amber-900" : "text-emerald-800"}`}
      >
        <BedDouble className="w-3.5 h-3.5 shrink-0" />
        {CABECERA[r.estado]}
        <span className="flex-1" />
        <span className="text-sm font-semibold whitespace-nowrap text-gray-900">
          {pesos(r.total)}
        </span>
      </p>
      <p className="mt-1 text-gray-900">
        {r.cabana} · {diaDeEstadia(r.llegada)} al {diaDeEstadia(r.salida)} ·{" "}
        {r.personas === 1 ? "1 persona" : `${String(r.personas)} personas`}
      </p>
      <p className="text-xs text-gray-600 break-words">
        {r.tarifa} · {r.nombre} {r.apellido} · {r.telefono} · {r.correo}
      </p>
      {alerta && (
        <p className="mt-1 text-xs text-amber-900">
          Aloha no confirmó si quedó creada. Mírala ahí antes de hacer otra.
        </p>
      )}
      {r.estado === "reservada" && (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-gray-600">
          <button
            type="button"
            onClick={() => onAvisar(textoDeReserva(r))}
            className="px-3 py-1.5 text-sm font-medium rounded-lg border border-emerald-300 bg-white text-emerald-900 hover:bg-emerald-100 whitespace-nowrap"
          >
            Escribir el aviso
          </button>
          {r.vence_en && (
            <span>Falta el pago. Plazo: {cuandoVence(r.vence_en)}</span>
          )}
        </div>
      )}
      {r.estado === "preparada" && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {confirma ? (
            <ConfirmInline
              question="Bloquea la cabaña y Aloha le escribe al cliente. ¿Reservar?"
              yesLabel="Sí, reservar"
              tono="exito"
              busy={ocupada}
              onYes={() => reservar.mutate()}
              onNo={() => setConfirma(false)}
            />
          ) : (
            <>
              <button
                type="button"
                disabled={ocupada || !r.se_puede}
                onClick={() => setConfirma(true)}
                className="px-3 py-1.5 text-sm font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 whitespace-nowrap disabled:opacity-50"
              >
                Reservar en Aloha
              </button>
              <button
                type="button"
                disabled={ocupada}
                onClick={() => descartar.mutate()}
                className="px-2 py-1.5 text-sm text-gray-600 hover:underline disabled:opacity-50"
              >
                Descartar
              </button>
              {!r.se_puede && (
                <span className="text-xs text-gray-600">
                  Todavía está apagado aquí
                </span>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
