import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { BedDouble } from "lucide-react";
import ConfirmInline from "../../components/ConfirmInline";
import { toast } from "../../components/toast/Toast";
import {
  crearLinkDePago,
  descartarReserva,
  liberarReserva,
  reservarCabana,
  simularPago,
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
  confirmada: "Reserva confirmada",
  liberada: "Reserva cancelada: la cabaña quedó libre",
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
  const [suelta, setSuelta] = useState(false);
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
  const link = useMutation({
    mutationFn: () => crearLinkDePago(chat, r.id),
    onSuccess: () => toast.success("Link de pago creado"),
    onError: (e) => toast.error(humanizeApiError(e, "No se pudo crear")),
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
            question={`Crea en Aloha un link por ${pesos(r.una_noche)}, una noche. ¿Crearlo?`}
            yesLabel="Sí, crear"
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
          {!r.link_pago && (
            <button
              type="button"
              disabled={ocupada || !r.se_puede}
              onClick={() => setConfirma(true)}
              className="px-3 py-1.5 text-sm font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 whitespace-nowrap disabled:opacity-50"
            >
              Crear link de pago
            </button>
          )}
          <button
            type="button"
            onClick={() => onAvisar(textoDeReserva(r))}
            className="px-3 py-1.5 text-sm font-medium rounded-lg border border-emerald-300 bg-white text-emerald-900 hover:bg-emerald-100 whitespace-nowrap"
          >
            Escribir el aviso
          </button>
          <button
            type="button"
            disabled={ocupada || !r.se_puede}
            onClick={() => setSuelta(true)}
            className={
              vencida
                ? "px-3 py-1.5 text-sm font-medium rounded-lg border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 whitespace-nowrap disabled:opacity-50"
                : "px-2 py-1.5 text-sm text-gray-600 hover:underline whitespace-nowrap disabled:opacity-50"
            }
          >
            Liberar cabaña
          </button>
          {r.vence_en && (
            <span className={vencida ? "font-medium text-amber-800" : ""}>
              {vencida
                ? "Se cumplió el plazo sin pago: "
                : "Falta el pago. Plazo: "}
              {cuandoVence(r.vence_en)}
            </span>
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
