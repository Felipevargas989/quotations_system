import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { BedDouble, X } from "lucide-react";
import ConfirmInline from "../../components/ConfirmInline";
import { toast } from "../../components/toast/Toast";
import {
  descartarReserva,
  liberarReserva,
  mandarLinkDePago,
  reservarCabana,
  simularPago,
  type ReservaDelChat,
} from "../../services/conversaciones.service";
import { useAuth } from "../../contexts/AuthContext";
import { humanizeApiError } from "../../utils/apiErrors";
import LateCheckout from "./LateCheckout";
import { cuandoVence, diaDeEstadia } from "./reservas";

const pesos = (n: number) => `$${n.toLocaleString("es-CL")}`;

const CABECERA = {
  preparada: "Reserva lista para aprobar",
  creando: "Reservando en Aloha…",
  reservada: "Reservada en Aloha",
  por_revisar: "Revísala en Aloha",
  confirmada: "Reserva confirmada",
  liberada: "Reserva cancelada: la cabaña quedó libre",
};

const SIN_PERMISO = "Tu cargo no reserva ni cobra desde el chat";

/** La cabaña que BelIA dejó lista (doc 28 §22). La reserva una persona. */
export default function Reserva({
  chat,
  reserva: r,
  mandado,
  lateMandado = false,
  onCambio,
  onCerrar,
}: {
  readonly chat: number;
  readonly reserva: ReservaDelChat;
  /** Al cliente ya le salió el link. */
  readonly mandado: boolean;
  /** Y el del late check-out. */
  readonly lateMandado?: boolean;
  readonly onCambio: () => unknown;
  /** Si la abrieron desde la ficha. */
  readonly onCerrar?: () => void;
}) {
  const puede = useAuth().permisos.includes("conversaciones_reservar");
  const [confirma, setConfirma] = useState(false);
  const [suelta, setSuelta] = useState(false);
  const reservar = useMutation({
    mutationFn: () => reservarCabana(chat, r.id),
    onSuccess: (nueva) => {
      if (nueva?.estado === "reservada")
        toast.success("Reservada, y el link ya le salió");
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
  const link = useMutation({
    mutationFn: () => mandarLinkDePago(chat, r.id),
    onSuccess: () => toast.success("Link enviado"),
    onError: (e) =>
      toast.error(humanizeApiError(e, "No se pudo mandar el link")),
    onSettled: () => {
      setConfirma(false);
      return onCambio();
    },
  });
  const liberar = useMutation({
    mutationFn: () => liberarReserva(chat, r.id),
    onSuccess: () => toast.success("La cabaña quedó libre"),
    onError: (e) => toast.error(humanizeApiError(e, "No se pudo liberar")),
    onSettled: () => {
      setSuelta(false);
      return onCambio();
    },
  });
  const simular = useMutation({
    mutationFn: (que: "pagar" | "vencer") => simularPago(chat, que),
    onError: (e) => toast.error(humanizeApiError(e, "No se pudo simular")),
    onSettled: onCambio,
  });
  const ocupada =
    simular.isPending ||
    reservar.isPending ||
    descartar.isPending ||
    link.isPending ||
    liberar.isPending;
  const alerta = r.estado === "por_revisar";
  const vencida = !!r.vence_en && Date.parse(r.vence_en) < Date.now();

  return (
    <section
      aria-label="Reserva de cabaña"
      className={`rounded-lg border px-3 py-2 text-sm ${
        alerta
          ? "border-amber-300 bg-amber-50"
          : "border-emerald-200 bg-emerald-50"
      }`}
    >
      <p
        className={`flex items-center gap-1.5 text-xs font-medium ${alerta ? "text-amber-900" : "text-emerald-800"}`}
      >
        <BedDouble className="w-3.5 h-3.5 shrink-0" />
        {r.simulada && r.estado === "reservada"
          ? "Reserva simulada"
          : CABECERA[r.estado]}
        {r.simulada && (
          <span className="px-1.5 rounded-full border border-violet-300 bg-violet-50 text-violet-800">
            Ensayo
          </span>
        )}
        <span className="flex-1" />
        <span className="text-sm font-semibold whitespace-nowrap text-gray-900">
          {pesos(r.total)}
        </span>
        {onCerrar && (
          <button
            type="button"
            aria-label="Ocultar la reserva"
            title="Ocultar"
            onClick={onCerrar}
            className="p-1 -my-1 -mr-1 rounded text-gray-500 hover:bg-white hover:text-gray-900"
          >
            <X className="w-4 h-4" />
          </button>
        )}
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
          {r.pagado
            ? `Está cancelada en Aloha y tiene ${pesos(r.pagado)} pagados.`
            : "Aloha no confirmó si quedó creada. Mírala ahí antes de hacer otra."}
        </p>
      )}
      {r.estado === "confirmada" && (
        <p className="mt-1 text-xs font-medium text-emerald-800">
          {r.pagado
            ? `Pagó ${pesos(r.pagado)} de ${pesos(r.total)}`
            : "Confirmada en Aloha, sin pago registrado"}
        </p>
      )}
      {r.simulada && r.estado === "reservada" && (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-gray-600">
          <button
            type="button"
            disabled={ocupada}
            onClick={() => simular.mutate("pagar")}
            className="px-3 py-1.5 text-sm font-medium rounded-lg bg-violet-600 text-white hover:bg-violet-700 whitespace-nowrap disabled:opacity-50"
          >
            Simular que pagó
          </button>
          <button
            type="button"
            disabled={ocupada}
            onClick={() => simular.mutate("vencer")}
            className="px-3 py-1.5 text-sm font-medium rounded-lg border border-violet-300 bg-white text-violet-900 hover:bg-violet-100 whitespace-nowrap disabled:opacity-50"
          >
            Simular que no pagó
          </button>
          En Aloha no hay nada reservado.
        </div>
      )}
      {r.estado === "reservada" && confirma && (
        <div className="mt-2">
          <ConfirmInline
            question={`Le manda al cliente el link por ${pesos(r.una_noche)}, una noche. ¿Mandarlo?`}
            yesLabel="Sí, mandar"
            tono="exito"
            busy={ocupada}
            onYes={() => link.mutate()}
            onNo={() => setConfirma(false)}
          />
        </div>
      )}
      {r.estado === "reservada" && suelta && (
        <div className="mt-2">
          <ConfirmInline
            question="Cancela la reserva en Aloha. ¿Revisaste si mandó un comprobante?"
            yesLabel="Sí, liberar"
            busy={ocupada}
            onYes={() => liberar.mutate()}
            onNo={() => setSuelta(false)}
          />
        </div>
      )}
      {r.estado === "reservada" && !r.simulada && !confirma && !suelta && (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-gray-600">
          {!mandado && (
            <button
              type="button"
              disabled={ocupada || !r.se_puede || !puede}
              onClick={() => setConfirma(true)}
              className="px-3 py-1.5 text-sm font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 whitespace-nowrap disabled:opacity-50"
            >
              Mandar link de pago
            </button>
          )}
          <button
            type="button"
            disabled={ocupada || !r.se_puede || !puede}
            onClick={() => setSuelta(true)}
            className={
              vencida
                ? "px-3 py-1.5 text-sm font-medium rounded-lg border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 whitespace-nowrap disabled:opacity-50"
                : "px-2 py-1.5 text-sm text-gray-600 hover:underline whitespace-nowrap disabled:opacity-50"
            }
          >
            Liberar cabaña
          </button>
          {!puede && <span>{SIN_PERMISO}</span>}
          {r.vence_en && (
            <span className={vencida ? "font-medium text-amber-800" : ""}>
              {vencida
                ? "Se cumplió el plazo sin pago: "
                : mandado
                  ? "Link enviado. Falta el pago. Plazo: "
                  : "Falta mandar el link. Plazo: "}
              {cuandoVence(r.vence_en)}
            </span>
          )}
        </div>
      )}
      {r.estado === "preparada" && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {confirma ? (
            <ConfirmInline
              question={`Bloquea la cabaña y le manda al cliente el link por ${pesos(r.una_noche)}. ¿Reservar?`}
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
                disabled={ocupada || !r.se_puede || !puede}
                onClick={() => setConfirma(true)}
                className="px-3 py-1.5 text-sm font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 whitespace-nowrap disabled:opacity-50"
              >
                Reservar y mandar link
              </button>
              <button
                type="button"
                disabled={ocupada}
                onClick={() => descartar.mutate()}
                className="px-2 py-1.5 text-sm text-gray-600 hover:underline disabled:opacity-50"
              >
                Descartar
              </button>
              {(!puede || !r.se_puede) && (
                <span className="text-xs text-gray-600">
                  {puede ? "Todavía está apagado aquí" : SIN_PERMISO}
                </span>
              )}
            </>
          )}
        </div>
      )}
      {r.estado === "confirmada" && r.late && (
        <LateCheckout
          chat={chat}
          reserva={r}
          late={r.late}
          mandado={lateMandado}
          puede={puede}
          onCambio={onCambio}
        />
      )}
    </section>
  );
}
